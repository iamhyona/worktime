/* 근무 통계 계산 한 곳. 근태 작성(PLYSH)과 근무표 앱(worktime)이 같은 함수를 쓴다.
   분 단위. 초과근무 = 주 40시간(2400분) 넘긴 시간. 합계가 0인 주(휴가·빈 주)는 평균에서 뺀다. (실장님 확정 2026-12-13) */
(function (g) {
  var WEEK = 2400;
  function weekOver(tot) { tot = +tot || 0; return Math.max(0, tot - WEEK); }
  function usedWeeks(weeks) { return (weeks || []).filter(function (w) { return (+w.tot || 0) > 0; }); }
  function avgOver(weeks) {
    var u = usedWeeks(weeks); if (!u.length) return null;
    return Math.round(u.reduce(function (s, w) { return s + weekOver(w.tot); }, 0) / u.length);
  }
  function lastWeekDelta(weeks) {
    var u = usedWeeks(weeks); return u.length > 1 ? (+u[u.length - 1].tot || 0) - (+u[u.length - 2].tot || 0) : null;
  }
  /* days: [{d, i, o, m}] 기록 있는 날(분). 야근한 날 = 퇴근 18시 30분(1110분) 이후 */
  function dayStats(days) {
    var R = days.filter(Boolean), longest = null;
    R.forEach(function (x) { if (!longest || x.m > longest.m) longest = x; });
    return { n: R.length, avgWork: R.length ? Math.round(R.reduce(function (s, x) { return s + x.m; }, 0) / R.length) : null,
      night: R.filter(function (x) { return x.o > 1110; }).length, longest: longest };
  }
  g.PLYSH_WTSTATS = { WEEK: WEEK, weekOver: weekOver, usedWeeks: usedWeeks, avgOver: avgOver, lastWeekDelta: lastWeekDelta, dayStats: dayStats };
  if (typeof module !== 'undefined') module.exports = g.PLYSH_WTSTATS;
})(typeof window !== 'undefined' ? window : this);
