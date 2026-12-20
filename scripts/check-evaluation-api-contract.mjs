import { readFile, readdir } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1]; };
const contractPath = resolve(root, option('--contract') ?? process.env.EVALUATION_API_CONTRACT ?? '../rag-lab/evaluation-api-contract.json');
const contract = JSON.parse(await readFile(contractPath, 'utf8'));
if (!Array.isArray(contract.endpoints)) throw new Error('Contract must provide an endpoints array.');

const endpointList = contract.endpoints.filter(item => String(item.module || '').includes('EVALUATION') || /Evaluation/.test(item.controller || ''));
const routeSignature = (path) => path.replace(/\?.*$/, '').replace(/\/$/, '').replace(/\{[^}]+\}/g, '{}');
const endpointKey = (method, path) => `${method.toUpperCase()} ${routeSignature(path)}`;
const endpointMap = new Map(endpointList.map(item => [endpointKey(item.method, item.path), item]));
const apiDirectory = resolve(root, 'src/api');
const apiFiles = (await readdir(apiDirectory)).filter(name => /^evaluation.*\.ts$/i.test(name)).map(name => resolve(apiDirectory, name));
const results = [];

function literalPath(node, bindings, helpers, seen = new Set(), parameters = new Set()) {
  if (!node) return undefined;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isIdentifier(node)) {
    if (parameters.has(node.text)) return `{${node.text}}`;
    const binding = bindings.get(node.text);
    if (!binding || seen.has(node.text)) return undefined;
    const next = new Set(seen); next.add(node.text);
    return literalPath(binding, bindings, helpers, next, parameters);
  }
  if (ts.isTemplateExpression(node)) {
    let output = node.head.text;
    for (const span of node.templateSpans) {
      const value = pathInterpolation(span.expression, bindings, helpers, seen, parameters);
      if (value === undefined) return undefined;
      output += value + span.literal.text;
    }
    return output;
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = literalPath(node.left, bindings, helpers, seen, parameters);
    const right = literalPath(node.right, bindings, helpers, seen, parameters);
    return left === undefined || right === undefined ? undefined : left + right;
  }
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
    const helper = helpers.get(node.expression.text);
    if (!helper) return undefined;
    const nextParameters = new Set(parameters);
    helper.parameters.forEach((parameter, index) => {
      if (node.arguments[index] && ts.isIdentifier(node.arguments[index]) && parameters.has(node.arguments[index].text)) nextParameters.add(parameter);
      else if (node.arguments[index] && ts.isIdentifier(node.arguments[index])) nextParameters.add(node.arguments[index].text);
    });
    return literalPath(helper.body, bindings, helpers, seen, nextParameters);
  }
  return undefined;
}
function pathInterpolation(node, bindings, helpers, seen, parameters) {
  function rootName(expression) {
    if (ts.isIdentifier(expression)) return expression.text;
    if (ts.isPropertyAccessExpression(expression)) return rootName(expression.expression);
    if (ts.isElementAccessExpression(expression)) return rootName(expression.expression);
    return undefined;
  }
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['encodeURIComponent', 'String', 'Number'].includes(node.expression.text)) {
    const argument = node.arguments[0];
    if (argument) {
      const name = rootName(argument);
      if (name && parameters.has(name)) return `{${name}}`;
      if (name) return `{${name}}`;
      return pathInterpolation(argument, bindings, helpers, seen, parameters);
    }
  }
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const name = rootName(node);
    if (name) return `{${name}}`;
  }
  const value = literalPath(node, bindings, helpers, seen, parameters);
  if (value !== undefined) return value;
  if (ts.isIdentifier(node)) return `{${node.text}}`;
  return undefined;
}
function firstArgumentEnd(text, start) {
  let quote = '', template = false, depth = 0, escaped = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (escaped) { escaped = false; continue; }
    if (char === '\\') { escaped = true; continue; }
    if (template) {
      if (char === '`' && depth === 0) { template = false; continue; }
      if (char === '$' && text[index + 1] === '{') { depth++; index++; continue; }
      if (char === '}' && depth > 0) { depth--; continue; }
      continue;
    }
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '`') { template = true; continue; }
    if (char === '\'' || char === '"') { quote = char; continue; }
    if (char === '(' || char === '[' || char === '{') depth++;
    else if (char === ')' || char === ']' || char === '}') depth--;
    else if (char === ',' && depth === 0) return index;
  }
  return text.length;
}
function enclosingFunction(node) {
  for (let current = node; current; current = current.parent) {
    if (ts.isArrowFunction(current) || ts.isFunctionExpression(current)) return current;
  }
  return undefined;
}
function queryProperties(node, typeDeclarations) {
  if (!node) return undefined;
  if (ts.isObjectLiteralExpression(node)) return node.properties.filter(item => ts.isPropertyAssignment(item) || ts.isShorthandPropertyAssignment(item)).map(item => item.name.getText().replace(/^['"]|['"]$/g, ''));
  if (!ts.isIdentifier(node)) return undefined;
  const fn = enclosingFunction(node);
  const parameter = fn?.parameters.find(item => item.name.getText() === node.text);
  let type = parameter?.type;
  if (!type) return undefined;
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName)) type = typeDeclarations.get(type.typeName.text);
  if (type && ts.isTypeLiteralNode(type)) return type.members.filter(ts.isPropertySignature).map(item => item.name?.getText().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  return undefined;
}
function multipartFields(node, helpers) {
  if (!node || !ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return undefined;
  const helper = helpers.get(node.expression.text);
  if (!helper || !ts.isBlock(helper.body)) return undefined;
  const fields = new Set();
  function visit(current) {
    if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression) && current.expression.name.text === 'append' && current.arguments[0] && ts.isStringLiteral(current.arguments[0])) fields.add(current.arguments[0].text);
    ts.forEachChild(current, visit);
  }
  visit(helper.body);
  return fields;
}

for (const filePath of apiFiles) {
  const text = await readFile(filePath, 'utf8');
  const ast = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const bindings = new Map(), helpers = new Map(), typeDeclarations = new Map();
  for (const statement of ast.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) if (ts.isIdentifier(declaration.name) && declaration.initializer) {
      if (ts.isArrowFunction(declaration.initializer) && declaration.initializer.body) helpers.set(declaration.name.text, { body: declaration.initializer.body, parameters: declaration.initializer.parameters.map(item => item.name.getText()) });
      else bindings.set(declaration.name.text, declaration.initializer);
    }
  }
  for (const statement of ast.statements) if (ts.isInterfaceDeclaration(statement)) typeDeclarations.set(statement.name.text, ts.factory.createTypeLiteralNode(statement.members)); else if (ts.isTypeAliasDeclaration(statement) && ts.isTypeLiteralNode(statement.type)) typeDeclarations.set(statement.name.text, statement.type);
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'http' && ['get', 'post', 'put', 'delete'].includes(node.expression.name.text)) {
      const method = node.expression.name.text.toUpperCase();
      const rawPath = node.arguments[0];
      const resolved = literalPath(rawPath, bindings, helpers);
      if (resolved === undefined || resolved.includes('{path}')) results.push({ status: 'NOT_CONFIRMED', file: relative(root, filePath), method, expression: rawPath?.getText(ast) || 'missing path' });
      else {
        const path = resolved.replace(/\?.*$/, '');
        const match = endpointMap.get(endpointKey(method, path));
        if (!match && /\{(?:action|section|path)\}/.test(path)) results.push({ status: 'NOT_CONFIRMED', file: relative(root, filePath), method, path, reason: 'Dynamic route segment could not be statically expanded.' });
        else if (!match) results.push({ status: 'MISSING_IN_BACKEND_CONTRACT', file: relative(root, filePath), method, path });
        else {
          const required = match.requiredParameters || [];
          const requiredPath = required.filter(item => item.startsWith('path:')).length;
          const pathArgumentCount = [...path.matchAll(/\{[^}]+\}/g)].length;
          const missingPath = pathArgumentCount < requiredPath ? requiredPath - pathArgumentCount : 0;
          const queryRequired = required.filter(item => item.startsWith('query:')).map(item => item.slice(6));
          const multipartRequired = required.filter(item => item.startsWith('multipart:')).map(item => item.slice(10));
          const config = node.arguments[method === 'GET' || method === 'DELETE' ? 1 : 2];
          let queryNode;
          if (config && ts.isObjectLiteralExpression(config)) {
            const parameterProperty = config.properties.find(item => (ts.isPropertyAssignment(item) || ts.isShorthandPropertyAssignment(item)) && item.name.getText(ast) === 'params');
            queryNode = parameterProperty && ts.isPropertyAssignment(parameterProperty) ? parameterProperty.initializer : parameterProperty && ts.isShorthandPropertyAssignment(parameterProperty) ? parameterProperty.name : undefined;
          }
          const queryKeys = queryProperties(queryNode, typeDeclarations);
          const multipartKeys = multipartFields(node.arguments[1], helpers);
          const providedKeys = new Set([...(queryKeys || []), ...(multipartKeys || [])]);
          const missingQuery = queryKeys || multipartKeys ? queryRequired.filter(item => !providedKeys.has(item)) : [];
          const missingMultipart = multipartKeys ? multipartRequired.filter(item => !multipartKeys.has(item)) : [];
          const missingBody = required.includes('body') && (node.arguments.length < 2 || node.arguments[1].kind === ts.SyntaxKind.UndefinedKeyword);
          const broken = missingPath || missingQuery.length || missingMultipart.length || missingBody;
          const queryUnknown = queryRequired.length && !queryKeys && !multipartKeys;
          const multipartUnknown = multipartRequired.length && !multipartKeys;
          results.push({ status: broken ? 'CONTRACT_MISMATCH' : queryUnknown || multipartUnknown ? 'MATCHED_QUERY_NOT_CONFIRMED' : 'MATCHED', file: relative(root, filePath), method, path, ...(missingPath ? { missingPathParameterCount: missingPath } : {}), ...(missingQuery.length ? { missingQuery } : {}), ...(missingMultipart.length ? { missingMultipart } : {}), ...(missingBody ? { missingBody: true } : {}), ...(queryUnknown ? { requiredQueryUnconfirmed: queryRequired } : {}), ...(multipartUnknown ? { requiredMultipartUnconfirmed: multipartRequired } : {}) });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}

const evaluationViews = resolve(root, 'src/views/evaluation');
for (const name of (await readdir(evaluationViews)).filter(file => file.endsWith('.vue'))) {
  const filePath = resolve(evaluationViews, name);
  const text = await readFile(filePath, 'utf8');
  const script = text.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!script) continue;
  const ast = ts.createSourceFile(filePath, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const bindings = new Map(), helpers = new Map();
  for (const statement of ast.statements) if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) if (ts.isIdentifier(declaration.name) && declaration.initializer) {
    if (ts.isArrowFunction(declaration.initializer) && declaration.initializer.body) helpers.set(declaration.name.text, { body: declaration.initializer.body, parameters: declaration.initializer.parameters.map(item => item.name.getText()) });
    else bindings.set(declaration.name.text, declaration.initializer);
  }
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'http' && ['get', 'post', 'put', 'delete'].includes(node.expression.name.text)) {
      const method = node.expression.name.text.toUpperCase();
      const path = literalPath(node.arguments[0], bindings, helpers);
      if (!path) results.push({ status: 'NOT_CONFIRMED', file: relative(root, filePath), method, expression: node.arguments[0]?.getText(ast) || 'missing path' });
      else {
        const match = endpointMap.get(endpointKey(method, path));
        results.push(match ? { status: 'MATCHED', file: relative(root, filePath), method, path } : { status: 'MISSING_IN_BACKEND_CONTRACT', file: relative(root, filePath), method, path });
      }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'downloadAnalytics') {
      const path = literalPath(node.arguments[0], bindings, helpers);
      if (!path) results.push({ status: 'NOT_CONFIRMED', file: relative(root, filePath), method: 'GET', expression: node.arguments[0]?.getText(ast) || 'missing path' });
      else {
        const match = endpointMap.get(endpointKey('GET', path));
        results.push(match ? { status: 'MATCHED', file: relative(root, filePath), method: 'GET', path } : { status: 'MISSING_IN_BACKEND_CONTRACT', file: relative(root, filePath), method: 'GET', path });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}

const endpointKeys = new Set(results.filter(item => item.path).map(item => endpointKey(item.method, item.path)));
function routePattern(template) {
  return new RegExp(`^${template.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{[^}]+\\\}/g, '[^/]+')}$`);
}
const uncertainRoutes = results.filter(item => item.status === 'NOT_CONFIRMED' && item.path).map(item => ({ method: item.method, path: item.path }));
const possiblyCovered = endpointList.filter(item => !endpointKeys.has(endpointKey(item.method, item.path)) && uncertainRoutes.some(route => route.method === item.method && routePattern(route.path).test(item.path))).map(item => endpointKey(item.method, item.path));
const uncovered = endpointList.filter(item => !endpointKeys.has(endpointKey(item.method, item.path)) && !possiblyCovered.includes(endpointKey(item.method, item.path))).map(item => endpointKey(item.method, item.path));
const modelEndpointCount = contract.endpoints.filter(item => String(item.module || '').includes('MODEL') || /Model/.test(item.controller || '')).length;
const report = { contract: relative(root, contractPath), contractTotalEndpointCount: contract.endpoints.length, contractEvaluationEndpointCount: endpointList.length, contractModelEndpointCount: modelEndpointCount, frontendCalls: results.length, matched: results.filter(item => item.status === 'MATCHED').length, queryUnconfirmed: results.filter(item => item.status === 'MATCHED_QUERY_NOT_CONFIRMED').length, mismatches: results.filter(item => item.status === 'MISSING_IN_BACKEND_CONTRACT' || item.status === 'CONTRACT_MISMATCH'), notConfirmed: results.filter(item => item.status === 'NOT_CONFIRMED' || item.status === 'MATCHED_QUERY_NOT_CONFIRMED').length, possiblyCoveredByDynamicCall: possiblyCovered, backendEndpointsNotSeenInFrontend: uncovered, calls: results };
console.log(JSON.stringify(report, null, 2));
if (report.mismatches.length) process.exitCode = 1;
