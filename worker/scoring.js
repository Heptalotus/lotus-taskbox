// The browser and Worker share one priority model. Dates are calendar days in Beijing.
const scoreNumber = value => Number.isInteger(value) && value >= 0 && value <= 100;
// One continuous two-dimensional palette for the plot and its actual data points.
// Importance controls blue-to-rose hue; urgency controls saturation toward neutral.
const priorityPalette = {low:[67,130,219],high:[230,81,143],neutral:[151,155,171],minimumSaturation:.4};
const colorCss = rgb => 'rgb('+rgb.map(v=>Math.round(v)).join(', ')+')';
function priorityColor(importance,urgency) {
  const i=Math.max(0,Math.min(100,importance))/100;
  const u=Math.max(0,Math.min(100,urgency))/100;
  const s=priorityPalette.minimumSaturation+(1-priorityPalette.minimumSaturation)*u;
  return colorCss(priorityPalette.low.map((v,k)=>{
    const hue=v+(priorityPalette.high[k]-v)*i;
    return priorityPalette.neutral[k]+(hue-priorityPalette.neutral[k])*s;
  }));
}
function priorityGroup(importance,urgency) {
  return importance>=50 ? (urgency>=50?'iu':'i') : (urgency>=50?'u':'low');
}
function compactTaskLabel(item) {
  // Agents save a semantic nickname. Older records and manually entered titles
  // still have a compact, deterministic fallback, rather than a wide title card.
  const preferred = String(item.short_label || '').trim();
  if (preferred) return Array.from(preferred).slice(0,10).join('');
  const title = String(item.title || '').replace(/（[^）]*）|\([^)]*\)/gu,'').trim();
  const phrase = title.replace(/^(?:跟进|准备|了解|确认|协调|完成|及时|尽快|关于)\s*/u,'').split(/[，,。；;：:]/u)[0].trim();
  const chars = Array.from(phrase || title || '待办');
  return chars.slice(0,8).join('').trim();
}
const beijingDay = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0,10);
const daysUntil = (date, today) => Math.round((Date.parse(date+'T00:00:00Z') - Date.parse(today+'T00:00:00Z')) / 86400000);
function priorityOf(item, today = beijingDay()) {
  const evaluated = scoreNumber(item.importance_score);
  const importance = evaluated ? item.importance_score : item.important ? 70 : 30;
  // A confirmed deadline outweighs a suggested target on the same calendar day.
  // When both exist, use the larger pressure (e.g. an earlier preparation target).
  const confirmed = item.confirmed_date ? daysUntil(item.confirmed_date,today) : null;
  const suggested = item.suggested_date ? daysUntil(item.suggested_date,today) : null;
  const hard = confirmed === null ? 0 : Math.round(15+85*Math.exp(-Math.max(0,confirmed)/9));
  const soft = suggested === null ? 0 : Math.round(10+75*Math.exp(-Math.max(0,suggested)/7));
  const floor = scoreNumber(item.urgency_floor) ? item.urgency_floor : confirmed === null && suggested === null ? (item.urgent ? 60 : 20) : 0;
  const urgency = Math.max(hard,soft,floor);
  const dateText = (days,label) => days === null ? null : label + (days < 0 ? '已过去 '+(-days)+' 天' : days === 0 ? '今日' : '剩 '+days+' 天');
  const explanation = [dateText(confirmed,'已定日期：'),dateText(suggested,'建议日期：'),floor > 0 ? '基础紧急度 '+floor : null].filter(Boolean).join('；') || '暂无时间约束';
  return {importance,urgency,evaluated,explanation};
}
