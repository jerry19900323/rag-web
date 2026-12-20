export const TAB_STATE_VERSION = 1;

export function tabIdentity(routeName, params = {}, parameterKeys = []) {
  if (!parameterKeys.length) return String(routeName);
  const identity = parameterKeys.map(key => `${key}=${encodeURIComponent(String(params[key] ?? ''))}`).join('&');
  return `${routeName}:${identity}`;
}

export function keysToClose(tabs, targetKey, action) {
  const index = tabs.findIndex(tab => tab.key === targetKey);
  if (index < 0 || action === 'refresh') return [];
  let candidates;
  if (action === 'close') candidates = [tabs[index]];
  else if (action === 'others') candidates = tabs.filter(tab => tab.key !== targetKey);
  else if (action === 'left') candidates = tabs.slice(0, index);
  else if (action === 'right') candidates = tabs.slice(index + 1);
  else if (action === 'all') candidates = tabs;
  else return [];
  return candidates.filter(tab => !tab.fixed).map(tab => tab.key);
}

export function latestFallback(tabs, excludedKeys, defaultKey = 'home') {
  const survivors = tabs.filter(tab => !excludedKeys.has(tab.key));
  return survivors.reduce((latest, tab) => !latest || tab.lastVisited > latest.lastVisited ? tab : latest, undefined)?.key
    || (survivors.some(tab => tab.key === defaultKey) ? defaultKey : defaultKey);
}

export function closePlan(tabs, requestedKeys, currentKey, defaultKey = 'home', preferredKey) {
  const requested = new Set(requestedKeys);
  const closing = tabs.filter(tab => requested.has(tab.key) && !tab.fixed).map(tab => tab.key);
  const excluded = new Set(closing);
  return {
    closing,
    dirty: tabs.filter(tab => excluded.has(tab.key) && tab.dirty).map(tab => tab.key),
    nextKey: excluded.has(currentKey) ? (preferredKey && !excluded.has(preferredKey) ? preferredKey : latestFallback(tabs, excluded, defaultKey)) : currentKey,
    closesCurrent: excluded.has(currentKey),
  };
}

export function safeEvictionCandidate(tabs, activeKey) {
  return [...tabs].filter(tab => !tab.fixed && !tab.dirty && tab.key !== activeKey).sort((a, b) => a.lastVisited - b.lastVisited)[0]?.key;
}

export function sanitizeTabForStorage(tab, policy) {
  const params = {};
  for (const key of policy?.tabParams || []) {
    const value = tab.params?.[key];
    if (typeof value === 'string' && value.length <= 300) params[key] = value;
  }
  const query = {};
  for (const key of policy?.persistQuery || []) {
    const value = tab.query?.[key];
    if (typeof value === 'string' && value.length <= 300) query[key] = value;
    else if (Array.isArray(value) && value.every(item => typeof item === 'string' && item.length <= 300)) query[key] = value;
  }
  return { name: tab.name, params, query, lastVisited: Number(tab.lastVisited) || 0 };
}

export function restoreTabSnapshot(raw, expectedScope, policies, allowed) {
  if (typeof raw !== 'string') return [];
  try {
    const envelope=JSON.parse(raw);
    if(envelope?.version!==TAB_STATE_VERSION||envelope.scope!==expectedScope||!Array.isArray(envelope.tabs))return [];
    const seen=new Set();const restored=[];
    for(const entry of envelope.tabs){
      if(!entry||typeof entry!=='object'||typeof entry.name!=='string'||!allowed(entry.name))continue;
      const policy=policies[entry.name];if(!policy)continue;
      const params={};for(const key of policy.tabParams||[])if(typeof entry.params?.[key]==='string'&&entry.params[key].length<=300)params[key]=entry.params[key];
      if((policy.tabParams||[]).some(key=>!params[key]))continue;
      const query={};for(const key of policy.persistQuery||[]){const value=entry.query?.[key];if(typeof value==='string'&&value.length<=300)query[key]=value;else if(Array.isArray(value)&&value.every(item=>typeof item==='string'&&item.length<=300))query[key]=value;}
      const identity=tabIdentity(entry.name,params,policy.tabParams||[]);if(seen.has(identity))continue;
      seen.add(identity);restored.push({name:entry.name,params,query,lastVisited:Number(entry.lastVisited)||0});
    }
    return restored;
  }catch{return [];}
}
