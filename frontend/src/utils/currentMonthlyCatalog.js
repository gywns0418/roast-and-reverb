export const koreaToday = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Seoul'}).format(new Date());

// Keep archived catalog records intact; only current sale windows are selectable.
export function currentMonthlyCatalog(rows, today = koreaToday()) {
  return rows.filter(product =>
    /^\d{4}-\d{2}-\d{2}$/.test(product.saleStart || '') &&
    /^\d{4}-\d{2}-\d{2}$/.test(product.saleEnd || '') &&
    product.saleStart <= today && today <= product.saleEnd &&
    (product.items?.length > 0 || product.goods?.length > 0)
  );
}

// One series button per current product, so two specials on sale at once both stay reachable.
export function currentEditionTabs(current, editions) {
  const counts = {};
  for (const product of current) counts[product.edition] = (counts[product.edition] || 0) + 1;
  return editions.flatMap(([key, label]) =>
    current.filter(product => product.edition === key).map(product => ({key: product.sourceUrl || key, label, product, shared: counts[key] > 1}))
  );
}
