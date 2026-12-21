import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { challengeEngine, localDateKey } from '../src/engine/challenge';
import { parseDuration, parseQuickLog } from '../src/components/layout/quickLog';
import { calculateOverallRating, emptyRating, isValidRating } from '../src/domains/ratingMetrics';
import { buildOverallSeries, computeStudyDashboard, resolveStudySessions } from '../src/domains/analytics';
import { sessionSeconds } from '../src/domains/study';
import { suggestedNext, weeklyWorkoutBars } from '../src/domains/workouts';
import type { WorkoutSession } from '../src/domains/workouts';
import type { PlanWorkout } from '../src/domains/trainingPlan';
import { addDays } from '../src/domains/reviews';

describe('challengeEngine', () => {
  it('switches target from 75 to 150 once Day 76+ is reached', () => {
    assert.equal(challengeEngine.getTargetDays(1), 75);
    assert.equal(challengeEngine.getTargetDays(75), 75);
    assert.equal(challengeEngine.getTargetDays(76), 150);
    assert.equal(challengeEngine.getTargetDays(150), 150);
  });

  it('computes day number up to 150 with -1 penalty per missed day', () => {
    const today = localDateKey();
    const start = addDays(today, -80);
    const days = Array.from({ length: 80 }, (_, i) => ({
      ...challengeEngine.createEmptyDay(addDays(start, i)),
      completed: true,
    }));
    // 80 completed days before today -> Day 81
    assert.equal(challengeEngine.getDayNumber(start, days), 81);

    // Miss 2 days -> streak 78 - 2 = 76 -> Day 77
    days[10].completed = false;
    days[11].completed = false;
    assert.equal(challengeEngine.getDayNumber(start, days), 77);
  });

  it('marks day complete only when all 6 tasks and reflection are present', () => {
    let day = challengeEngine.createEmptyDay('2026-12-18');
    for (const t of ['read', 'speak', 'study', 'train', 'spanish'] as const) {
      day = challengeEngine.completeTask(day, t);
    }
    assert.equal(day.completed, false);
    day = challengeEngine.saveReflection(day, 'First principles note');
    assert.equal(day.tasks.journal, true);
    assert.equal(day.completed, true);
  });
});

describe('quickLog', () => {
  const ctx = {
    activeBook: null,
    categories: [{ id: 'c1', name: 'DSA', createdAt: '', archived: false }],
    languages: [
      { id: 'spanish', name: 'Spanish', nativeName: 'Español', currentLevel: 53, createdAt: '' },
      { id: 'german', name: 'German', nativeName: 'Deutsch', currentLevel: 1, createdAt: '' },
    ],
  };

  it('parses durations across formats', () => {
    assert.deepEqual(parseDuration('45m two pointers'), { sec: 2700, rest: 'two pointers' });
    assert.deepEqual(parseDuration('1.5h'), { sec: 5400, rest: '' });
    assert.deepEqual(parseDuration('1h30'), { sec: 5400, rest: '' });
  });

  it('matches language quick-log entries', () => {
    const items = parseQuickLog('language ger', ctx);
    assert.equal(items.length, 1);
    assert.equal(items[0].action?.type, 'language');
    if (items[0].action?.type === 'language') {
      assert.equal(items[0].action.language.id, 'german');
    }
  });
});

describe('ratingMetrics', () => {
  it('validates whole-number ratings 1..5 and computes 1-decimal average', () => {
    const r = { writing: 5, ideas: 4, structure: 4, engagement: 5, impact: 4 };
    assert.equal(isValidRating(r), true);
    assert.equal(calculateOverallRating(r), 4.4);
    assert.equal(isValidRating(emptyRating()), false);
    assert.equal(isValidRating({ ...r, writing: 4.5 }), false);
  });
});

describe('analytics & workouts', () => {
  it('combines legacy spanish and new language events while skipping archived events', () => {
    const today = '2026-12-18';
    const series = buildOverallSeries(
      [],
      [
        { timestamp: '2026-12-17T10:00:00.000Z', domain: 'spanish', eventType: 'practice_completed', data: {} },
        { timestamp: '2026-12-18T10:00:00.000Z', domain: 'language', eventType: 'practice_completed', data: {} },
        { timestamp: '2026-12-18T11:00:00.000Z', domain: 'speaking', eventType: 'topic_completed', data: {}, metadata: { archived: true } },
      ],
      'week',
      today,
      '2026-12-14',
    );
    assert.equal(series.length, 1);
    assert.equal(series[0].languagePractices, 2);
    assert.equal(series[0].speakingTopics, 0);
  });

  it('marks weekly workout bars as 1 for workouts and 0 for rest/missed days across custom cycles', () => {
    const customPlan: PlanWorkout[] = [
      {
        id: 'w1',
        name: 'Upper',
        color: '#2563d9',
        mainLift: 'Bench press',
        exercises: [
          { id: 'ex1', name: 'Bench press', muscles: 'Chest', sets: 3, range: '6–8', rest: 180, groups: ['Chest'] },
        ],
      },
      {
        id: 'w2',
        name: 'Lower',
        color: '#1e9a52',
        mainLift: 'Back squat',
        exercises: [
          { id: 'ex2', name: 'Back squat', muscles: 'Quads', sets: 3, range: '5–8', rest: 180, groups: ['Quads'], lower: true },
        ],
      },
    ];

    const sessions: WorkoutSession[] = [
      {
        id: 's1',
        date: '2026-12-14',
        kind: 'plan',
        cycleId: 'c1',
        cycleTitle: 'Strength Block',
        workout: 'w1',
        sport: null,
        variant: null,
        easy: false,
        sets: { ex1: [{ kg: 70, reps: 6, done: true }] },
        durationMin: null,
        notes: '',
        createdAt: '2026-12-14T10:00:00Z',
        updatedAt: '2026-12-14T10:00:00Z',
        completedAt: '2026-12-14T11:00:00Z',
        eventId: 'e1',
      },
      {
        id: 's2',
        date: '2026-12-15',
        kind: 'rest',
        workout: null,
        sport: null,
        variant: null,
        easy: false,
        sets: {},
        durationMin: null,
        notes: '',
        createdAt: '2026-12-15T10:00:00Z',
        updatedAt: '2026-12-15T10:00:00Z',
        completedAt: '2026-12-15T10:00:00Z',
        eventId: 'e2',
      },
    ];

    assert.equal(suggestedNext(sessions, customPlan), 'w2');
    const bars = weeklyWorkoutBars(sessions, '2026-12-18', customPlan);
    assert.equal(bars.length, 7);
    assert.equal(bars[0].trained, 1); // Mon 2026-12-14 (Upper)
    assert.equal(bars[1].trained, 0); // Tue 2026-12-15 (Rest)
    assert.equal(bars[2].trained, 0); // Wed 2026-12-16 (None)
  });

  it('guards sessionSeconds against NaN, Infinity, and negatives', () => {
    assert.equal(sessionSeconds({ durationSec: NaN }), 0);
    assert.equal(sessionSeconds({ durationSec: Infinity }), 0);
    assert.equal(sessionSeconds({ durationSec: -300 }), 0);
    assert.equal(sessionSeconds({ hoursStudied: -2 }), 0);
    assert.equal(sessionSeconds({ durationSec: 120 }), 120);
  });

  it('excludes Rest days from buildOverallSeries workouts and avoids rounding drift', () => {
    const today = '2026-12-21';
    const events = [
      {
        timestamp: `${today}T10:00:00.000Z`,
        domain: 'fitness',
        eventType: 'workout_logged',
        data: { workoutType: 'Push', muscles: ['Chest'] },
      },
      {
        timestamp: `${today}T12:00:00.000Z`,
        domain: 'fitness',
        eventType: 'workout_logged',
        data: { workoutType: 'Rest', muscles: ['Rest'] },
      },
      ...Array.from({ length: 10 }, () => ({
        timestamp: `${today}T09:00:00.000Z`,
        domain: 'study',
        eventType: 'study_session',
        data: { durationSec: 29 },
      })),
    ];
    const series = buildOverallSeries([], events, 'week', today, today);
    assert.equal(series[0].workouts, 1); // Rest excluded
    assert.equal(series[0].studyMinutes, 5); // 290s rounded once = 5m (not 0m)
  });

  it('handles invalid timestamps and preserves colorMapOverride without rounding drift', () => {
    const resolved = resolveStudySessions(
      [
        {
          id: 'bad',
          timestamp: 'not-a-date',
          categoryId: 'c1',
          categoryName: 'DSA',
          topic: 'Bad',
          subTopic: '',
          durationSec: 60,
          details: '',
          planned: '',
          autoSaved: false,
        },
        ...Array.from({ length: 20 }, (_, i) => ({
          id: `s-${i}`,
          timestamp: '2026-12-21T10:00:00.000Z',
          categoryId: 'c1',
          categoryName: 'DSA',
          topic: 'Trees',
          subTopic: '',
          durationSec: 4,
          details: '',
          planned: '',
          autoSaved: false,
        })),
      ],
      [{ id: 'c1', name: 'DSA', createdAt: '' }],
      [],
    );
    const override = new Map([['Trees', '#3ecf8e']]);
    const stats = computeStudyDashboard(resolved, resolved, {
      granularity: 'day',
      fromDate: '2026-12-21',
      toDate: '2026-12-21',
      todayKey: '2026-12-21',
      colorBy: 'topic',
      colorMapOverride: override,
    });
    assert.equal(stats.colorMap.get('Trees'), '#3ecf8e');
    assert.equal(stats.timeSeries[0].totalMinutes, 1.3); // 80s = 1.3m (not 2.0m)
    assert.equal(stats.weekdayPattern[0].totalMinutes, 1.3);
  });
});
