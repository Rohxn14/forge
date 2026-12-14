import { useState, useEffect, useMemo } from 'react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { BookRatingDisplay } from '../ui/BookRatingDisplay';
import { formatDuration, sessionSeconds } from '../../domains/study';
import '../../styles/theme.css';

interface Event {
  id: string;
  timestamp: string;
  domain: string;
  eventType: string;
  data: any;
  metadata?: any;
}

/** Archived events stay in the database (the Library reads them) but are hidden from the log. */
function isArchived(event: Event): boolean {
  try {
    const meta = typeof event.metadata === 'string' ? JSON.parse(event.metadata) : event.metadata;
    return !!meta?.archived;
  } catch {
    return false;
  }
}

const DOMAINS = [
  { id: 'all', label: 'All Logs', icon: '📋', color: 'var(--frost)' },
  { id: 'reading', label: 'Reading', icon: '📚', color: 'var(--ember)' },
  { id: 'fitness', label: 'Fitness', icon: '💪', color: 'var(--molten)' },
  { id: 'spanish', label: 'Spanish', icon: '🇪🇸', color: '#00e5ff' },
  { id: 'speaking', label: 'Speaking', icon: '🎙️', color: '#d500f9' },
  { id: 'study', label: 'Study', icon: '🧠', color: 'var(--steel)' },
] as const;

export function DomainTimelineScreen() {
  const [allEvents, setAllEvents] = useState<Event[]>([]);
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const { setScreen } = useForgeStore();

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setIsLoading(true);
    try {
      const data: Event[] = (await api.getEvents()).filter((e: Event) => !isArchived(e));
      const sorted = data.sort((a: Event, b: Event) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      setAllEvents(sorted);
    } catch (error) {
      console.error('Error loading detailed logs:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allEvents.length };
    for (const event of allEvents) {
      counts[event.domain] = (counts[event.domain] || 0) + 1;
    }
    return counts;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter(event => {
      // Domain filter
      if (selectedDomain !== 'all' && event.domain !== selectedDomain) {
        return false;
      }

      // Search query filter
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      const domainMatch = event.domain.toLowerCase().includes(q);
      const typeMatch = event.eventType.toLowerCase().includes(q);

      const dataStr = typeof event.data === 'string'
        ? event.data.toLowerCase()
        : JSON.stringify(event.data).toLowerCase();

      return domainMatch || typeMatch || dataStr.includes(q);
    });
  }, [allEvents, selectedDomain, searchQuery]);

  const getDomainInfo = (domain: string) => {
    const found = DOMAINS.find(d => d.id === domain);
    return found || { id: domain, label: domain, icon: '⚡', color: 'var(--gray-light)' };
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return `Today at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
    }

    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const renderEventDetails = (event: Event) => {
    const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;

    switch (event.eventType) {
      case 'book_finished':
        return (
          <div style={{ display: 'flex', gap: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {data.coverUrl ? (
              <img
                src={data.coverUrl}
                alt={data.title}
                style={{ width: '64px', height: '96px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0 }}
              />
            ) : (
              <div style={{
                width: '64px',
                height: '96px',
                background: 'var(--gray-dark)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                borderRadius: '4px',
                flexShrink: 0
              }}>
                📚
              </div>
            )}
            <div style={{ flex: 1, minWidth: '220px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <h4 style={{ color: 'var(--frost)', fontSize: '20px', margin: 0, fontWeight: 'bold' }}>
                    {data.title || 'Finished Book'}
                  </h4>
                  {data.author && (
                    <p style={{ color: 'var(--gray-light)', fontSize: '14px', margin: '2px 0 8px 0' }}>
                      by {data.author}
                    </p>
                  )}
                </div>

                {(data.ratings || data.overallRating) && (
                  <BookRatingDisplay ratings={data.ratings} overallRating={data.overallRating} compact />
                )}
              </div>

              {data.description && (
                <blockquote style={{
                  margin: '8px 0 0 0',
                  padding: '8px 12px',
                  background: 'rgba(0, 0, 0, 0.25)',
                  borderLeft: '3px solid var(--ember)',
                  borderRadius: '0 4px 4px 0',
                  color: 'var(--frost)',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  fontStyle: 'italic'
                }}>
                  "{data.description}"
                </blockquote>
              )}

              {data.ratings && (
                <BookRatingDisplay ratings={data.ratings} overallRating={data.overallRating} />
              )}
            </div>
          </div>
        );

      case 'book_started':
        return (
          <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'center' }}>
            {data.coverUrl ? (
              <img
                src={data.coverUrl}
                alt={data.title}
                style={{ width: '45px', height: '65px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0 }}
              />
            ) : (
              <div style={{
                width: '45px',
                height: '65px',
                background: 'var(--gray-dark)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                borderRadius: '4px',
                flexShrink: 0
              }}>
                📖
              </div>
            )}
            <div>
              <p style={{ color: 'var(--frost)', fontSize: '16px', fontWeight: 'bold', margin: 0 }}>
                Started Reading: {data.title}
              </p>
              {data.author && (
                <p style={{ color: 'var(--gray-light)', fontSize: '13px', margin: '2px 0 0 0' }}>
                  Author: {data.author}
                </p>
              )}
            </div>
          </div>
        );

      case 'reading_session':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{
              background: 'rgba(255, 107, 0, 0.15)',
              border: '1px solid var(--ember)',
              color: 'var(--ember)',
              padding: '6px 12px',
              borderRadius: '20px',
              fontSize: '15px',
              fontWeight: 'bold',
              fontFamily: 'var(--font-mono)'
            }}>
              📖 Read today
            </span>
          </div>
        );

      case 'workout_logged':
        return (
          <div>
            <span style={{
              background: 'rgba(255, 61, 0, 0.15)',
              border: '1px solid var(--molten)',
              color: 'var(--molten)',
              padding: '6px 12px',
              borderRadius: '20px',
              fontSize: '14px',
              fontWeight: 'bold'
            }}>
              💪 {data.workoutType || 'Workout'} Completed
            </span>
            {data.durationSec > 0 && (
              <span style={{ color: 'var(--frost)', fontSize: '14px', marginLeft: '10px', fontFamily: 'var(--font-mono)' }}>
                ⏱️ {formatDuration(data.durationSec)}
              </span>
            )}
            {data.notes && (
              <p style={{ color: 'var(--frost)', fontSize: '14px', marginTop: '8px' }}>
                {data.notes}
              </p>
            )}
          </div>
        );

      case 'study_session':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{
                background: 'rgba(41, 182, 246, 0.15)',
                border: '1px solid var(--steel)',
                color: 'var(--steel)',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '13px',
                fontWeight: 'bold'
              }}>
                {data.category || 'Study'}
              </span>
              {data.subTopic && (
                <span style={{
                  background: 'var(--surface-hover)',
                  color: 'var(--text-muted)',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  fontSize: '13px',
                  fontWeight: '600'
                }}>
                  {data.subTopic}
                </span>
              )}
              {sessionSeconds(data) > 0 && (
                <span style={{ color: 'var(--frost)', fontSize: '14px', fontFamily: 'var(--font-mono)' }}>
                  ⏱️ {formatDuration(sessionSeconds(data))}
                </span>
              )}
            </div>
            {(data.topic || data.details) && (
              <p style={{ color: 'var(--gray-light)', fontSize: '14px', margin: 0 }}>
                {data.topic || data.details}
              </p>
            )}
            {data.planned && data.planned !== (data.topic || data.details) && (
              <p style={{ color: 'var(--gray-mid)', fontSize: '13px', margin: 0 }}>
                Planned: {data.planned}
              </p>
            )}
          </div>
        );

      case 'topic_completed':
        return (
          <div>
            <p style={{ color: 'var(--frost)', fontSize: '16px', fontWeight: 'bold', margin: 0 }}>
              🎙️ Topic Completed: {data.topic}
            </p>
            {data.difficulty && (
              <div style={{ color: '#d500f9', fontSize: '13px', marginTop: '4px' }}>
                Difficulty Rating: {'★'.repeat(data.difficulty)}
              </div>
            )}
          </div>
        );

      case 'level_up':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{
              background: 'linear-gradient(135deg, #00e5ff, #00b0ff)',
              color: '#000',
              padding: '6px 14px',
              borderRadius: '20px',
              fontSize: '14px',
              fontWeight: 'bold'
            }}>
              ⚡ LEVELED UP
            </span>
            <span style={{ color: 'var(--frost)', fontSize: '16px', fontWeight: 'bold', fontFamily: 'var(--font-mono)' }}>
              Reached Level {data.level}
            </span>
          </div>
        );

      default:
        return (
          <div style={{ color: 'var(--frost)', fontSize: '14px', fontFamily: 'var(--font-mono)' }}>
            {typeof data === 'object' ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {Object.entries(data).map(([k, v]) => (
                  <span key={k} style={{ background: 'rgba(255,255,255,0.05)', padding: '2px 8px', borderRadius: '4px' }}>
                    <strong>{k}:</strong> {String(v)}
                  </span>
                ))}
              </div>
            ) : String(data)}
          </div>
        );
    }
  };

  return (
    <div className="ice-screen" style={{ minHeight: '100vh', paddingBottom: 'var(--space-xl)' }}>
      <div className="container">

        {/* Header */}
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <button
            onClick={() => setScreen('home')}
            className="btn btn-fire"
            style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)' }}
          >
            ← Back to Dashboard
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
            <div>
              <h1 className="ice-text" style={{ fontSize: '64px', margin: 0, letterSpacing: '1px' }}>
                DETAILED LOGS
              </h1>
              <p style={{ color: 'var(--frost)', fontSize: '18px', margin: '4px 0 0 0' }}>
                Comprehensive activity ledger and domain-level event history
              </p>
            </div>

            {/* Quick Stats pill */}
            <div style={{
              display: 'flex',
              gap: '12px',
              background: 'rgba(10, 42, 74, 0.5)',
              border: '1px solid var(--steel)',
              padding: '10px 18px',
              borderRadius: '8px'
            }}>
              <div>
                <div style={{ color: 'var(--gray-light)', fontSize: '11px', textTransform: 'uppercase' }}>Total Events</div>
                <div style={{ color: 'var(--frost)', fontSize: '20px', fontWeight: 'bold', fontFamily: 'var(--font-mono)' }}>
                  {allEvents.length}
                </div>
              </div>
              <div style={{ borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: '12px' }}>
                <div style={{ color: 'var(--gray-light)', fontSize: '11px', textTransform: 'uppercase' }}>Filtered</div>
                <div style={{ color: 'var(--ember)', fontSize: '20px', fontWeight: 'bold', fontFamily: 'var(--font-mono)' }}>
                  {filteredEvents.length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Domain Filter Tabs */}
        <div style={{
          display: 'flex',
          gap: '8px',
          marginBottom: 'var(--space-md)',
          flexWrap: 'wrap'
        }}>
          {DOMAINS.map(domain => {
            const count = domainCounts[domain.id] || 0;
            const isSelected = selectedDomain === domain.id;

            return (
              <button
                key={domain.id}
                onClick={() => setSelectedDomain(domain.id)}
                style={{
                  background: isSelected ? 'rgba(0, 229, 255, 0.15)' : 'rgba(10, 30, 50, 0.4)',
                  border: isSelected ? `2px solid ${domain.color}` : '1px solid rgba(255, 255, 255, 0.12)',
                  color: isSelected ? 'var(--frost)' : 'var(--gray-light)',
                  padding: '8px 16px',
                  borderRadius: '24px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: isSelected ? 'bold' : 'normal',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'all 0.2s ease',
                  boxShadow: isSelected ? `0 0 12px ${domain.color}40` : 'none'
                }}
              >
                <span>{domain.icon}</span>
                <span>{domain.label}</span>
                <span style={{
                  background: isSelected ? domain.color : 'rgba(255, 255, 255, 0.1)',
                  color: isSelected ? '#000' : 'var(--gray-light)',
                  borderRadius: '10px',
                  padding: '1px 7px',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  fontFamily: 'var(--font-mono)'
                }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Bar */}
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <input
            type="text"
            className="input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="🔍 Search logs by keyword, book title, workout, or event..."
            style={{
              background: 'rgba(10, 35, 60, 0.6)',
              borderColor: searchQuery ? 'var(--frost)' : 'var(--gray-dark)',
              borderRadius: '8px',
              padding: '12px 16px',
              fontSize: '15px'
            }}
          />
        </div>

        {/* Logs Feed */}
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-xl)', color: 'var(--frost)' }}>
            <p className="pulse-fire">Loading detailed logs...</p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div style={{
            background: 'rgba(10, 42, 74, 0.4)',
            border: '2px solid var(--steel)',
            borderRadius: '8px',
            padding: 'var(--space-xl)',
            textAlign: 'center'
          }}>
            <p style={{ color: 'var(--frost)', fontSize: '18px', margin: 0 }}>
              No log entries match your criteria.
            </p>
            <p style={{ color: 'var(--gray-light)', fontSize: '14px', marginTop: '6px' }}>
              Try adjusting your domain filter or search query.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            {filteredEvents.map(event => {
              const domainInfo = getDomainInfo(event.domain);

              return (
                <div
                  key={event.id}
                  style={{
                    background: 'rgba(10, 35, 60, 0.4)',
                    borderLeft: `4px solid ${domainInfo.color}`,
                    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRight: '1px solid rgba(255, 255, 255, 0.08)',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '0 8px 8px 0',
                    padding: 'var(--space-md) var(--space-lg)',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(10, 45, 75, 0.6)';
                    e.currentTarget.style.borderColor = domainInfo.color;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(10, 35, 60, 0.4)';
                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
                  }}
                >
                  {/* Top Bar: Icon, Domain, Event Type, Timestamp */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 'var(--space-sm)',
                    paddingBottom: '6px',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.05)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '16px' }}>{domainInfo.icon}</span>
                      <span style={{
                        color: domainInfo.color,
                        fontFamily: 'var(--font-display)',
                        fontSize: '14px',
                        textTransform: 'uppercase',
                        letterSpacing: '1px',
                        fontWeight: 'bold'
                      }}>
                        {event.domain}
                      </span>
                      <span style={{ color: 'var(--gray-dark)' }}>•</span>
                      <span style={{
                        color: 'var(--gray-light)',
                        fontSize: '12px',
                        textTransform: 'lowercase',
                        background: 'rgba(255,255,255,0.05)',
                        padding: '2px 8px',
                        borderRadius: '4px'
                      }}>
                        {event.eventType.replace('_', ' ')}
                      </span>
                    </div>

                    <span style={{
                      color: 'var(--gray-light)',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)'
                    }}>
                      {formatTimestamp(event.timestamp)}
                    </span>
                  </div>

                  {/* Body Content */}
                  <div style={{ paddingTop: '4px' }}>
                    {renderEventDetails(event)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}