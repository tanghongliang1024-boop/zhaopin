// All recruiting dates in the board are published in China Standard Time.
(() => {
  'use strict';
  const DAY = 86400000;
  const HOUR = 3600000;
  const CST = 8 * HOUR;
  const parsed = new Map();
  const evaluations = new WeakMap();

  function isoDay(ms) {
    return new Date(ms + CST).toISOString().slice(0, 10);
  }

  // Do not let the browser's timezone or Date.parse's invalid-date rollover
  // change a published day. Unzoned dates/times are explicitly Beijing time.
  function parse(value) {
    if (!value || typeof value !== 'string') return null;
    if (parsed.has(value)) return parsed.get(value);
    const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
    if (!m) return null;
    const [, day, h, min, sec, zone] = m;
    const midnight = Date.parse(day + 'T00:00:00+08:00');
    if (!Number.isFinite(midnight) || isoDay(midnight) !== day) return null;
    const timed = h !== undefined;
    const ms = timed ? Date.parse(day + 'T' + h + ':' + min + ':' + (sec || '00') + (zone || '+08:00')) : midnight;
    if (!Number.isFinite(ms)) return null;
    const local = new Date(ms + CST).toISOString();
    const endOfDay = h === '24' && (!zone || zone === '+08:00');
    const clock = !timed ? '' : endOfDay ? '24:00' : local.slice(11, 19).replace(/:00$/, '');
    const dayText = endOfDay ? day : local.slice(0, 10);
    const [year, month, date] = dayText.split('-');
    const dateText = year + '年' + Number(month) + '月' + Number(date) + '日';
    const result = {
      ms, day: dayText, clock,
      display: dateText + (clock ? ' ' + clock + '（北京时间）' : '（具体时刻见原文）'),
      dayNumber: Math.floor((ms + CST) / DAY) - (endOfDay ? 1 : 0)
    };
    parsed.set(value, result);
    return result;
  }

  function info(role, now = Date.now()) {
    now = Number(now);
    const previous = evaluations.get(role);
    if (previous?.at === now) return previous.result;
    const time = role.deadlineTime || role.time;
    const end = role.sourceIsDirectory ? null :
      parse(role.deadlineAt) || parse(time && role.deadline ? role.deadline + ' ' + time : role.deadline);
    const start = parse(role.opens);
    // An unspecified hour is considered past once the whole local day has elapsed.
    const boundary = end ? end.ms + (end.clock ? 0 : DAY) : null;
    const daysLeft = end ? end.dayNumber - Math.floor((Number(now) + CST) / DAY) : null;
    let state = 'unknown';
    const removed = role.archived || role.closed || ['closed', '已结束', '原岗位页已下线'].includes(role.sourceStatus);
    if (removed || role.sourceStatus === '已截止' || (end && now >= boundary)) state = 'closed';
    else if (role.sourceStatus === 'pending') state = 'pending';
    else if (!role.sourceIsDirectory && start && now < start.ms) state = 'upcoming';
    else if (end) state = 'open';
    else if (/招满|招到即止/.test(role.timingNote || '')) state = 'rolling';
    const today = state === 'open' && daysLeft === 0;
    const week = state === 'open' && daysLeft >= 0 && daysLeft < 7;
    const labels = {open: today ? '今日截止' : '报名期内', closed: removed ? '已下架' : '已截止', pending:'待核验', upcoming: '尚未开始报名', rolling: '招满即止', unknown: '报名期限待核实'};
    const display = role.sourceIsDirectory ? '各岗位分别列明' : end?.display || role.timingNote || '截止日期未公布';
    const result = {state, label: labels[state], display, today, week, daysLeft,
      day: end?.day || '', clock: end?.clock || '', cutoff: boundary, startsAt:start?.ms ?? null,
      listed: !['closed', 'upcoming', 'pending'].includes(state),
      canCalendar: !!end && state !== 'closed' && state !== 'pending'};
    evaluations.set(role, {at:now, result});
    return result;
  }

  function matches(role, filter, now = Date.now()) {
    if (!filter) return true;
    const d = info(role, now);
    switch (filter) {
      case 'today': return d.today;
      case 'week': return d.week;
      case 'future': return d.state === 'open';
      case 'past': return d.state === 'closed';
      case 'unknown': return d.state === 'unknown' || d.state === 'rolling';
      default: return d.state === filter;
    }
  }

  const priority = {open: 0, rolling: 1, upcoming: 2, unknown: 3, pending: 4, closed: 5};
  function compare(a, b, mode = 'priority', now = Date.now()) {
    const first = info(a, now);
    const second = info(b, now);
    if (mode === 'deadline' && first.canCalendar && second.canCalendar) return first.cutoff - second.cutoff;
    if (mode === 'deadline' && first.canCalendar !== second.canCalendar) return first.canCalendar ? -1 : 1;
    const rank = priority[first.state] - priority[second.state];
    if (rank) return rank;
    const recentA = a.published || a.opens || '';
    const recentB = b.published || b.opens || '';
    return recentA === recentB ? 0 : recentA > recentB ? -1 : 1;
  }

  const encoder = new TextEncoder();
  const utcStamp = ms => new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
  function escapeText(text) {
    return String(text || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');
  }
  function fold(line) {
    let physical = '', length = 0, result = '';
    for (const character of line) {
      const n = encoder.encode(character).length;
      if (length + n > 75) {
        result += physical + '\r\n';
        physical = ' ';
        length = 1;
      }
      physical += character;
      length += n;
    }
    return result + physical;
  }
  function eventId(role) {
    const id = role.bookmarkKey || JSON.stringify([role.company, role.unit, role.title, role.batch, role.code, role.location, role.major, role.kind]);
    let hash = 14695981039346656037n;
    for (const byte of encoder.encode(id)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
    return hash.toString(16) + '@xiangqi-jobs';
  }
  function publicSource(role) {
    try {
      const url = new URL(role.source || role.url);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }
  function reminder(d, now) {
    if (d.clock) {
      for (const span of [DAY, HOUR, 15 * 60000, 60000]) {
        if (d.cutoff - span >= now) return d.cutoff - span;
      }
      // A deadline less than a minute away calls for attention immediately.
      return now;
    }
    const morning = parse(d.day).ms + 9 * HOUR;
    if (morning - DAY > now) return morning - DAY;
    if (morning > now) return morning;
    return now;
  }
  function calendar(role, now = Date.now()) {
    const d = info(role, now);
    if (!d.canCalendar) return '';
    const title = '报名截止 · ' + [role.company, role.title].filter(Boolean).join(' · ');
    const source = publicSource(role);
    const details = ['报名截止：' + d.display, role.unit && role.unit !== role.company ? '用人单位：' + role.unit : '',
      role.location ? '工作地点：' + role.location : '', source ? '招聘原文：' + source : ''].filter(Boolean).join('\n');
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Xiangqi//Recruitment deadlines//ZH-CN','CALSCALE:GREGORIAN',
      'BEGIN:VEVENT','UID:' + eventId(role),'DTSTAMP:' + utcStamp(now),'SUMMARY:' + escapeText(title)];
    if (d.clock) lines.push('DTSTART:' + utcStamp(d.cutoff));
    else lines.push('DTSTART;VALUE=DATE:' + d.day.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + isoDay(d.cutoff).replace(/-/g, ''));
    lines.push('DESCRIPTION:' + escapeText(details), 'TRANSP:TRANSPARENT');
    if (source) lines.push('URL:' + source);
    lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER;VALUE=DATE-TIME:' + utcStamp(reminder(d, Number(now))),
      'DESCRIPTION:' + escapeText(title),'END:VALARM','END:VEVENT','END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  function download(role, now = Date.now()) {
    const content = calendar(role, now);
    if (!content) return false;
    const url = URL.createObjectURL(new Blob([content], {type:'text/calendar;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    const name = (role.title || '岗位').replace(/[<>:"/\\|?*\x00-\x1F]/g, '').slice(0, 65);
    link.download = name + '-报名截止.ics';
    link.target = '_blank';
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  window.Deadlines = Object.freeze({info, matches, compare, calendar, download});
})();
