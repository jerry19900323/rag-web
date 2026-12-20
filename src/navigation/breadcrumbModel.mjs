export function buildBreadcrumbTrail({ groupLabel, menuLabel, menuRouteName, parents = [], routeParams = {}, currentLabel }) {
  if (!groupLabel || !menuLabel || !currentLabel) return [];
  const result = [{ label: groupLabel }];
  const menuAlreadyPresent = parents[0]?.label === menuLabel;
  if (!menuAlreadyPresent) result.push({ label: menuLabel, routeName: menuRouteName, params: {} });
  const visibleParents = menuAlreadyPresent ? parents.slice(1) : parents;
  for (const parent of visibleParents) {
    const params = {};
    for (const key of parent.params || []) {
      const value = routeParams[key];
      if (value !== undefined && value !== null && String(value)) params[key] = String(value);
    }
    const complete = (parent.params || []).every(key => params[key]);
    result.push({ label: parent.label, ...(parent.routeName && complete ? { routeName: parent.routeName, params } : {}) });
  }
  result.push({ label: currentLabel });
  return result;
}
