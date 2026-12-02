import { apiFetch } from './api';
import React, { useState, useEffect, useCallback } from 'react';
import { User, Sparkles, Shirt, Calendar, Trash2, ArrowLeft, ExternalLink, RefreshCw, Star, CheckCircle2 } from 'lucide-react';
import { supabase } from './supabaseClient';

function readCachedLooks(key) {
  try {
    const looks = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(looks) ? looks : [];
  } catch {
    return [];
  }
}

function sameLook(first, second) {
  return first.image_data === second.image_data && first.category === second.category &&
    (first.score ?? null) === (second.score ?? null) &&
    (first.critique ?? null) === (second.critique ?? null);
}

export default function ProfilePage({ user, onNavigate, onLogout }) {
  const [looks, setLooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'tops' | 'bottoms' | 'one-pieces'
  const [selectedLook, setSelectedLook] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [wardrobeError, setWardrobeError] = useState('');
  const userId = user?.id;
  const storageKey = `ootd_looks_${userId}`;

  const fetchLooks = useCallback(async (signal) => {
    if (!userId) return;
    setLoading(true);
    setWardrobeError('');
    try {
      const cached = readCachedLooks(storageKey);
      let saved;
      if (supabase) {
        let query = supabase.from('saved_looks').select('*').eq('user_id', userId)
          .order('created_at', { ascending: false });
        if (signal) query = query.abortSignal(signal);
        const { data, error } = await query;
        if (error) throw error;
        saved = data;
      } else {
        const token = localStorage.getItem('ootd_auth_token');
        const response = await apiFetch('/api/auth/history', {
          headers: { Authorization: `Bearer ${token}` },
          signal
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error);
        saved = data.looks;
      }
      if (signal?.aborted) return;
      const unmatchedCache = cached.filter(look => !saved.some(row => sameLook(row, look)));
      setLooks([
        ...saved,
        ...unmatchedCache.map(look => ({ ...look, cached: true }))
      ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    } catch {
      if (!signal?.aborted) setWardrobeError('Could not load saved looks. Please try again.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [storageKey, userId]);

  useEffect(() => {
    const controller = new AbortController();
    fetchLooks(controller.signal);
    return () => controller.abort();
  }, [fetchLooks]);

  const handleDeleteLook = async (look, event) => {
    event.stopPropagation();
    if (!window.confirm('Are you sure you want to remove this look from your wardrobe?')) return;
    setDeletingId(look.id);
    setWardrobeError('');
    try {
      if (!look.cached && supabase) {
        const { data, error } = await supabase.from('saved_looks').delete()
          .eq('user_id', userId).eq('id', look.id).select('id');
        if (error || !data?.length) throw error || new Error('Look not found.');
      } else if (!look.cached) {
        const token = localStorage.getItem('ootd_auth_token');
        const response = await apiFetch('/api/auth/delete-look', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ id: look.id })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error);
      }

      const cached = readCachedLooks(storageKey);
      const remaining = cached.filter(row => look.cached ? row.id !== look.id : !sameLook(row, look));
      if (remaining.length !== cached.length) {
        if (remaining.length) localStorage.setItem(storageKey, JSON.stringify(remaining));
        else localStorage.removeItem(storageKey);
      }
      setLooks(previous => previous.filter(row => row.id !== look.id || row.cached !== look.cached));
      if (selectedLook === look) setSelectedLook(null);
    } catch {
      setWardrobeError('Could not finish removing this look. Refresh your wardrobe and try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const collectionKey = `ootd_collections_${userId}`;
  const [groups, setGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem(collectionKey)) || []; }
    catch { return []; }
  });
  const [collection, setCollection] = useState('');
  const [name, setName] = useState('');
  function saveGroups(next) {
    try {
      localStorage.setItem(collectionKey, JSON.stringify(next));
      setGroups(next);
      return true;
    } catch {
      setWardrobeError('Could not save collections on this device.');
      return false;
    }
  }
  const filteredLooks = looks.filter(look =>
    (activeTab === 'all' || (look.category || 'tops').toLowerCase() === activeTab) &&
    (!collection || groups.find(group => group.name === collection)?.ids.includes(look.id)));

  const scores = looks.flatMap(look => {
    const match = String(look.score ?? '').trim().match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*10)?$/);
    return match && Number(match[1]) <= 10 ? [Number(match[1])] : [];
  });

  const formattedDate = (dateString) => {
    if (!dateString) return 'Recent';
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <main className="profile-page-container">
      {/* Neo-brutalist Top Bar / Navigation */}
      <div className="profile-hero">
        <div className="profile-hero-inner">
          <button 
            type="button" 
            className="btn-back-link"
            onClick={() => onNavigate('studio')}
          >
            <ArrowLeft size={16} />
            <span>Back to Studio</span>
          </button>

          {/* Profile Identity Card */}
          <div className="profile-card">
            <div className="profile-avatar-circle">
              <span className="profile-avatar-letter">
                {(user?.name || user?.email || 'U')[0].toUpperCase()}
              </span>
            </div>

            <div className="profile-info">
              <div className="profile-badge-row">
                <span className="badge-member">⚡ MEMBER</span>
                <span className="badge-provider">{supabase ? 'SUPABASE AUTH' : 'LOCAL ACCOUNT'}</span>
              </div>
              <h1 className="profile-user-name">{user?.name || 'Fashion Explorer'}</h1>
              <p className="profile-user-email">{user?.email}</p>
            </div>

            {/* Metrics Counters */}
            <div className="profile-stats-grid">
              <div className="profile-stat-box">
                <span className="stat-number">{looks.length}</span>
                <span className="stat-label">SAVED LOOKS</span>
              </div>
              <div className="profile-stat-box highlight">
                <span className="stat-number">
                  {loading ? 'Loading' : scores.length
                    ? `${(scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)}/10`
                    : 'Unrated'}
                </span>
                <span className="stat-label">AVG STYLE SCORE</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Wardrobe Try-On Gallery Section */}
      <section className="profile-wardrobe-section">
        <div className="wardrobe-section-header">
          <div className="wardrobe-title-wrap">
            <h2 className="wardrobe-heading">FITTING ROOM ARCHIVES</h2>
            <p className="wardrobe-sub">Every virtual outfit generated & saved to your personal wardrobe</p>
          </div>

          <div className="wardrobe-actions">
            {/* Category Filter Pills */}
            <div className="category-filter-pills">
              {['all', 'tops', 'bottoms', 'one-pieces'].map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-pill ${activeTab === cat ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(cat)}
                >
                  {cat === 'all' ? 'All Looks' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                  {cat === 'all' && <span className="pill-count">({looks.length})</span>}
                </button>
              ))}
            </div>

            <button 
              type="button" 
              className="btn-refresh-wardrobe"
              onClick={() => fetchLooks()}
              title="Refresh Gallery"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Gallery Content */}
        <form className="collection-tools" onSubmit={event => {
          event.preventDefault();
          const title = name.trim();
          if (!title) return;
          if (!groups.some(group => group.name === title) && !saveGroups([...groups, {name: title, ids: []}])) return;
          setName('');
          setCollection(title);
        }}>
          <label>Collection <select value={collection} onChange={event => setCollection(event.target.value)}>
            <option value="">All collections</option>{groups.map(group => <option key={group.name}>{group.name}</option>)}
          </select></label>
          <input aria-label="New collection name" placeholder="New collection name" maxLength={80} value={name} onChange={event => setName(event.target.value)} />
          <button disabled={!name.trim()}>Create collection</button>
        </form>
        {wardrobeError && <p role="alert">{wardrobeError}</p>}
        {loading ? (
          <div className="wardrobe-empty-state">
            <div className="wardrobe-spinner"></div>
            <p>Loading your saved looks from database…</p>
          </div>
        ) : filteredLooks.length === 0 ? (
          <div className="wardrobe-empty-state">
            <div className="empty-icon-box">
              <Shirt size={48} />
            </div>
            <h3>No outfits found in this category</h3>
            <p>
              {looks.length === 0
                ? "You haven't saved any virtual try-ons yet. Step into the Studio to fit your first outfit!"
                : "No looks match the selected filter."}
            </p>
            <button 
              type="button" 
              className="btn-ink empty-cta"
              onClick={() => onNavigate('studio')}
            >
              <Sparkles size={16} />
              <span>Try on an Outfit Now</span>
            </button>
          </div>
        ) : (
          <div className="wardrobe-grid">
            {filteredLooks.map((look, idx) => (
              <div 
                key={look.id || idx} 
                className="wardrobe-card"
                onClick={() => setSelectedLook(look)}
              >
                <div className="wardrobe-card-media">
                  <img 
                    src={look.image_data || look.image} 
                    alt={`Fit ${look.category || 'try-on'}`} 
                    loading="lazy"
                  />
                  <div className="wardrobe-card-badges">
                    <span className="badge-category">{look.category || 'tops'}</span>
                    {look.score && (
                      <span className="badge-score">
                        <Star size={11} fill="#141414" />
                        <span>{look.score}</span>
                      </span>
                    )}
                  </div>
                  <button 
                    type="button"
                    className="btn-delete-look"
                    onClick={(e) => handleDeleteLook(look, e)}
                    disabled={deletingId === look.id}
                    title="Remove look"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                <div className="wardrobe-card-info">
                  {/^https?:\/\//i.test(look.product_url || '') && <a href={look.product_url} target="_blank" rel="noreferrer"
                    onClick={event => event.stopPropagation()}>View original product</a>}
                  {groups.length > 0 && <details onClick={event => event.stopPropagation()}><summary>Collections</summary>
                    {groups.map(group => <label key={group.name} style={{display: 'block'}}>
                      <input type="checkbox" checked={group.ids.includes(look.id)} onChange={event => saveGroups(groups.map(item =>
                        item.name !== group.name ? item : {...item, ids: event.target.checked
                          ? [...item.ids, look.id] : item.ids.filter(id => id !== look.id)}))} /> {group.name}</label>)}
                  </details>}
                  <div className="card-info-row">
                    <span className="card-date">
                      <Calendar size={12} />
                      <span>{formattedDate(look.created_at)}</span>
                    </span>
                    <span className="card-id">#LOOK-{String(look.id || idx + 1).padStart(3, '0')}</span>
                  </div>
                  {look.critique && (
                    <p className="card-critique-preview">
                      "{look.critique.slice(0, 75)}…"
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full-view Modal when clicking a look */}
      {selectedLook && (
        <div className="modal-backdrop" onClick={() => setSelectedLook(null)}>
          <div className="look-detail-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="badge-category">{selectedLook.category || 'tops'}</span>
                <h3 className="modal-title">Look #{String(selectedLook.id).padStart(3, '0')}</h3>
              </div>
              <button 
                type="button" 
                className="btn-modal-close"
                onClick={() => setSelectedLook(null)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-image-col">
                <img 
                  src={selectedLook.image_data || selectedLook.image} 
                  alt="Full Outfit Try-On" 
                />
              </div>
              <div className="modal-details-col">
                <div className="modal-meta-box">
                  <span className="meta-label">Captured on</span>
                  <span className="meta-value">{formattedDate(selectedLook.created_at)}</span>
                </div>

                {selectedLook.score && (
                  <div className="modal-meta-box highlight">
                    <span className="meta-label">AI Stylist Rating</span>
                    <span className="meta-score-val">{selectedLook.score}</span>
                  </div>
                )}

                {selectedLook.critique && (
                  <div className="modal-critique-box">
                    <h4>Stylist Feedback</h4>
                    <p>{selectedLook.critique}</p>
                  </div>
                )}

                <div className="modal-actions-row">
                  <a 
                    href={selectedLook.image_data || selectedLook.image} 
                    download={`ootd-look-${selectedLook.id}.png`}
                    className="btn-ink modal-download-btn"
                  >
                    <span>Download HD Fit</span>
                  </a>
                  <button 
                    type="button"
                    className="btn-modal-delete"
                    onClick={(e) => handleDeleteLook(selectedLook, e)}
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
