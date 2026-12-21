import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDateWindowQuarters,
  computeDayQuarters,
  computeQuarterSummary,
  computeTodayActivity,
  dayQuarterLevel,
  consistencyLevel,
  earliestTrackedDate,
} from '../src/domains/studyQuarters';
import { appendClosedSegment, elapsedOf } from '../src/timer/useTimer';
import type { StudySession } from '../src/domains/study';
import type { ActiveStudyTimer } from '../src/timer/studyTimers';

const local = (dateKey: string, h: number, m = 0) => {
  const [y, mo, d] = dateKey.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m, 0, 0).toISOString();
};

describe('studyQuarters', () => {
  it('splits segments across Q1–Q4 boundaries and tracks off-hours separately', () => {
    const events = [
      {
        timestamp: local('2026-12-14', 22, 0),
        domain: 'study',
        eventType: 'study_session',
        data: JSON.stringify({
          segments: [
            { start: local('2026-12-14', 11, 30), end: local('2026-12-14', 12, 30) }, // 30m Q1 + 30m Q2
            { start: local('2026-12-14', 21, 15), end: local('2026-12-14', 22, 0) },  // 45m off-hours
          ],
        }),
      },
    ];

    const summary = computeQuarterSummary(events, '2026-12-14', '2026-12-20', '2026-12-20');
    assert.equal(summary.quarters[0].totalSec, 1800);
    assert.equal(summary.quarters[1].totalSec, 1800);
    assert.equal(summary.quarters[2].totalSec, 0);
    assert.equal(summary.quarters[3].totalSec, 0);
    assert.equal(summary.quarters[0].activeDays, 1);
    assert.equal(summary.quarters[1].activeDays, 1);
    assert.equal(summary.offHoursSec, 2700);
    assert.equal(summary.offHoursDays, 1);
    assert.equal(summary.trackedSessionCount, 1);
    assert.equal(summary.untrackedSessionCount, 0);
  });

  it('ignores runs shorter than 5 minutes for active-day consistency and merges overlaps', () => {
    const events = [
      {
        timestamp: local('2026-12-15', 10, 3),
        domain: 'study',
        eventType: 'study_session',
        data: {
          segments: [
            { start: local('2026-12-15', 10, 0), end: local('2026-12-15', 10, 3) }, // 3m (< 5m)
          ],
        },
      },
      {
        timestamp: local('2026-12-16', 19, 0),
        domain: 'study',
        eventType: 'study_session',
        data: {
          segments: [
            { start: local('2026-12-16', 18, 0), end: local('2026-12-16', 19, 0) },
            { start: local('2026-12-16', 18, 30), end: local('2026-12-16', 19, 15) }, // overlaps 30m
          ],
        },
      },
    ];

    const summary = computeQuarterSummary(events, '2026-12-14', '2026-12-20', '2026-12-20');
    assert.equal(summary.quarters[0].totalSec, 180);
    assert.equal(summary.quarters[0].activeDays, 0); // under 5m threshold
    assert.equal(summary.quarters[3].totalSec, 75 * 60); // merged 18:00..19:15 = 75m
    assert.equal(summary.quarters[3].activeDays, 1);
  });

  it('splits cross-midnight segments across local days as off-hours', () => {
    const events = [
      {
        timestamp: local('2026-12-15', 0, 30),
        domain: 'study',
        eventType: 'study_session',
        data: {
          segments: [
            { start: local('2026-12-14', 23, 30), end: local('2026-12-15', 0, 30) },
          ],
        },
      },
    ];
    const summary = computeQuarterSummary(events, '2026-12-14', '2026-12-15', '2026-12-15');
    assert.equal(summary.days[0].offHoursSec, 1800);
    assert.equal(summary.days[1].offHoursSec, 1800);
    assert.equal(summary.offHoursDays, 2);
  });

  it('counts legacy sessions without segments as untracked', () => {
    const events = [
      {
        timestamp: local('2026-12-14', 10, 0),
        domain: 'study',
        eventType: 'study_session',
        data: { durationSec: 3600 },
      },
    ];
    const summary = computeQuarterSummary(events, '2026-12-14', '2026-12-20', '2026-12-20');
    assert.equal(summary.trackedSessionCount, 0);
    assert.equal(summary.untrackedSessionCount, 1);
    assert.equal(summary.quarters[0].totalSec, 0);
  });

  it('maps green intensity levels monotonically', () => {
    assert.equal(dayQuarterLevel(0), 0);
    assert.equal(dayQuarterLevel(4 * 60), 0);
    assert.equal(dayQuarterLevel(10 * 60), 1);
    assert.equal(dayQuarterLevel(45 * 60), 2);
    assert.equal(dayQuarterLevel(90 * 60), 3);
    assert.equal(dayQuarterLevel(150 * 60), 4);

    assert.equal(consistencyLevel(0, 0), 0);
    assert.equal(consistencyLevel(20, 1), 1);
    assert.equal(consistencyLevel(40, 2), 2);
    assert.equal(consistencyLevel(70, 5), 3);
    assert.equal(consistencyLevel(90, 6), 4);
  });

  it('includes live running timer segments in computeTodayActivity', () => {
    const today = '2026-12-21';
    const sessions: StudySession[] = [
      {
        id: 's1',
        timestamp: local(today, 10, 30),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'Joins',
        subTopic: '',
        durationSec: 1800,
        details: '',
        planned: '',
        segments: [{ start: local(today, 10, 0), end: local(today, 10, 30) }],
        autoSaved: false,
      },
    ];
    const timers: ActiveStudyTimer[] = [
      {
        name: 'study:c2',
        categoryId: 'c2',
        categoryName: 'DSA',
        subTopic: '',
        planned: '',
        running: true,
        autoPaused: false,
        elapsedMs: 25 * 60 * 1000,
        segments: [],
        startedAt: Date.parse(local(today, 18, 0)),
        firstStartedAt: Date.parse(local(today, 18, 0)),
        dateKey: today,
      },
    ];

    const res = computeTodayActivity(sessions, timers, today, Date.parse(local(today, 18, 25)));
    assert.equal(res.quarters[0].sec, 1800);
    assert.equal(res.quarters[3].sec, 1500);
    assert.equal(res.windows.length, 2);
    assert.equal(res.windows[1].running, true);
  });

  it('appendClosedSegment appends valid closed runs and ignores invalid ranges', () => {
    const base = {
      accumulatedMs: 0,
      startedAt: 1000,
      firstStartedAt: 1000,
      segments: [],
      meta: {},
    };
    const next = appendClosedSegment(base, 61000);
    assert.equal(next.length, 1);
    assert.equal(Date.parse(next[0].start), 1000);
    assert.equal(Date.parse(next[0].end), 61000);
    assert.equal(appendClosedSegment({ ...base, startedAt: null }, 61000).length, 0);
    assert.equal(appendClosedSegment(base, 500).length, 0);
  });

  it('marks future quarters on today as future and hides future time', () => {
    const today = '2026-12-21';
    const nowMs = Date.parse(local(today, 17, 50)); // 5:50 PM (inside Q3; Q4 is future)
    const sessions: StudySession[] = [
      {
        id: 's1',
        timestamp: local(today, 19, 20),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'Joins',
        subTopic: '',
        durationSec: 5400,
        details: '',
        planned: '',
        segments: [
          { start: local(today, 9, 30), end: local(today, 10, 30) },  // Q1: 60m
          { start: local(today, 18, 30), end: local(today, 19, 20) }, // Q4: future at 17:50
        ],
        autoSaved: false,
      },
    ];

    const day = computeDayQuarters(sessions, [], today, today, nowMs);
    assert.equal(day.quarters[0].status, 'past');
    assert.equal(day.quarters[0].sec, 3600);
    assert.equal(day.quarters[2].status, 'active');
    assert.equal(day.quarters[3].status, 'future');
    assert.equal(day.quarters[3].sec, 0);
    assert.equal(day.quarterTotalSec, 3600);
  });

  it('computes date-wise 7-day weekly and quarterly averages excluding future quarters', () => {
    const today = '2026-12-21';
    const nowMs = Date.parse(local(today, 17, 50)); // Q4 has not started today
    const sessions: StudySession[] = [
      {
        id: 'd1',
        timestamp: local('2026-12-20', 19, 0),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'CTEs',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [
          { start: local('2026-12-20', 9, 0), end: local('2026-12-20', 10, 0) },  // Q1 60m
          { start: local('2026-12-20', 18, 0), end: local('2026-12-20', 19, 0) }, // Q4 60m
        ],
        autoSaved: false,
      },
      {
        id: 'd2',
        timestamp: local('2026-12-21', 10, 0),
        categoryId: 'c1',
        categoryName: 'DSA',
        topic: 'Trees',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [
          { start: local('2026-12-21', 9, 0), end: local('2026-12-21', 10, 0) }, // Q1 60m
        ],
        autoSaved: false,
      },
    ];

    const win = computeDateWindowQuarters(sessions, [], '2026-12-20', '2026-12-21', today, nowMs);
    assert.equal(win.quarterElapsedDays[0], 2); // Q1 elapsed on both days
    assert.equal(win.quarterAvgSec[0], 3600);  // (60m + 60m) / 2 = 60m
    assert.equal(win.quarterElapsedDays[3], 1); // Q4 elapsed only on Dec 20
    assert.equal(win.quarterAvgSec[3], 3600);  // 60m / 1 = 60m
    assert.equal(win.dailyAvgSec, Math.round(10800 / 2)); // 3h total / 2 days = 1h30m/d
  });

  it('excludes future days and pre-challengeStart days from computeQuarterSummary', () => {
    const events = [
      {
        timestamp: local('2026-12-14', 10, 0),
        domain: 'study',
        eventType: 'study_session',
        data: { segments: [{ start: local('2026-12-14', 9, 0), end: local('2026-12-14', 10, 0) }] },
      },
      {
        timestamp: local('2026-12-19', 10, 0),
        domain: 'study',
        eventType: 'study_session',
        data: { segments: [{ start: local('2026-12-19', 9, 0), end: local('2026-12-19', 10, 0) }] },
      },
      {
        timestamp: local('2026-12-22', 10, 0), // future
        domain: 'study',
        eventType: 'study_session',
        data: { segments: [{ start: local('2026-12-22', 9, 0), end: local('2026-12-22', 10, 0) }] },
      },
      {
        timestamp: local('2026-12-22', 11, 0), // future untracked
        domain: 'study',
        eventType: 'study_session',
        data: { durationSec: 1800 },
      },
    ];
    const summary = computeQuarterSummary(events, '2026-12-14', '2026-12-23', '2026-12-20', '2026-12-18');
    assert.equal(summary.denominatorDays, 3); // Dec 18..20
    assert.equal(summary.quarters[0].activeDays, 1); // only Dec 19
    assert.equal(summary.quarters[0].totalSec, 3600);
    assert.equal(summary.trackedSessionCount, 1);
    assert.equal(summary.untrackedSessionCount, 0);
  });

  it('floors date-window averages to effectiveStartDate and computes weighted overallQuarterAvgSec', () => {
    const today = '2026-12-21';
    const nowMs = Date.parse(local(today, 11, 0)); // Q1 active, Q2-Q4 future today
    const sessions: StudySession[] = [
      {
        id: 's1',
        timestamp: local('2026-12-20', 10, 0),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'Joins',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [
          { start: local('2026-12-20', 9, 0), end: local('2026-12-20', 10, 0) },
          { start: local('2026-12-20', 18, 0), end: local('2026-12-20', 19, 0) },
        ],
        autoSaved: false,
      },
      {
        id: 's2',
        timestamp: local('2026-12-21', 10, 0),
        categoryId: 'c1',
        categoryName: 'DSA',
        topic: 'DP',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [{ start: local('2026-12-21', 9, 0), end: local('2026-12-21', 10, 0) }],
        autoSaved: false,
      },
    ];
    assert.equal(earliestTrackedDate(sessions), '2026-12-20');
    const win = computeDateWindowQuarters(sessions, [], '2026-12-15', today, today, nowMs, '2026-12-20');
    assert.equal(win.elapsedDays, 2); // Dec 20..21 only, NOT 7!
    assert.deepEqual(win.quarterElapsedDays, [2, 1, 1, 1]); // 5 elapsed quarter slots
    assert.equal(win.overallQuarterAvgSec, Math.round(10800 / 5)); // weighted mean: 2160s
  });

  it('masks future-day off-hours and untracked counts in computeDateWindowQuarters', () => {
    const today = '2026-12-21';
    const nowMs = Date.parse(local(today, 8, 0)); // before 9 AM
    const sessions: StudySession[] = [
      {
        id: 'future-off',
        timestamp: local('2026-12-22', 22, 0),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'Late',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [{ start: local('2026-12-22', 21, 0), end: local('2026-12-22', 22, 0) }],
        autoSaved: false,
      },
      {
        id: 'future-untracked',
        timestamp: local('2026-12-22', 12, 0),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'Legacy',
        subTopic: '',
        durationSec: 1800,
        details: '',
        planned: '',
        autoSaved: false,
      },
    ];
    const win = computeDateWindowQuarters(sessions, [], '2026-12-20', '2026-12-22', today, nowMs);
    assert.equal(win.elapsedDays, 1); // Dec 20 only (today is before 9 AM with no off-hours)
    assert.equal(win.offHoursSec, 0);
    assert.equal(win.untrackedCount, 0);
    assert.equal(win.totalSec, 0);
  });

  it('merges overlapping intervals inside computeTodayActivity', () => {
    const today = '2026-12-21';
    const sessions: StudySession[] = [
      {
        id: 'a',
        timestamp: local(today, 11, 0),
        categoryId: 'c1',
        categoryName: 'SQL',
        topic: 'A',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [{ start: local(today, 10, 0), end: local(today, 11, 0) }],
        autoSaved: false,
      },
      {
        id: 'b',
        timestamp: local(today, 11, 30),
        categoryId: 'c2',
        categoryName: 'DSA',
        topic: 'B',
        subTopic: '',
        durationSec: 3600,
        details: '',
        planned: '',
        segments: [{ start: local(today, 10, 30), end: local(today, 11, 30) }],
        autoSaved: false,
      },
    ];
    const res = computeTodayActivity(sessions, [], today, Date.parse(local(today, 12, 0)));
    assert.equal(res.quarters[0].sec, 5400); // 1h 30m merged, NOT 2h
    assert.equal(res.totalTrackedSec, 5400);
  });

  it('elapsedOf clamps backward clock jumps to zero', () => {
    const timer = {
      accumulatedMs: 60_000,
      startedAt: 100_000,
      firstStartedAt: 50_000,
      meta: {},
    };
    assert.equal(elapsedOf(timer, 80_000), 60_000);
  });
});
