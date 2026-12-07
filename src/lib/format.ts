const WK = "日月火水木金土";
export const toDate = (d: string) => { const [y, m, x] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1, x)); };
export const jd = (d: string) => { const x = toDate(d); return `${x.getUTCMonth() + 1}月${x.getUTCDate()}日（${WK[x.getUTCDay()]}）`; };
export const jdy = (d: string) => `${toDate(d).getUTCFullYear()}年${jd(d)}`;
/** Today in Japan as YYYY-MM-DD */
export const todayJST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const level = (score: number) =>
  score >= 80 ? { label: "必読", cls: "lv3" } : score >= 70 ? { label: "注目", cls: "lv2" } : { label: "参考", cls: "lv1" };
export const relTime = (d: string, t: string) => {
  const ms = Date.parse(`${d}T${t || "12:00"}:00+09:00`);
  const min = (Date.now() - ms) / 6e4;
  if (min < 60) return `${Math.max(1, Math.round(min))}分前`;
  if (min < 1440) return `${Math.round(min / 60)}時間前`;
  return `${Math.round(min / 1440)}日前`;
};
