import React, { useState, useEffect } from 'react';
import { Plus, Search, Bookmark, Pencil, Trash2, Lock } from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import { formatDate, getCategoryColor, getCategoryIcon } from '../utils/formatters';
import Modal from '../components/Modal';

function Stories() {
  const [stories, setStories] = useState([]);
  const [filteredStories, setFilteredStories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedStory, setExpandedStory] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    category: 'discovery',
    artistId: '',
    albumId: '',
    tags: '',
    isPrivate: false,
  });
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);

  const categories = [
    { id: 'all', label: 'All Stories' },
    { id: 'discovery', label: 'Discovery' },
    { id: 'live', label: 'Live' },
    { id: 'people', label: 'People' },
    { id: 'places', label: 'Places' },
    { id: 'moments', label: 'Moments' },
    { id: 'artifacts', label: 'Artifacts' },
  ];

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    filterStories();
  }, [stories, selectedCategory, searchQuery]);

  const fetchData = async () => {
    try {
      const [storiesRes, artistsRes, albumsRes] = await Promise.all([
        get('/stories'),
        get('/artists'),
        get('/albums'),
      ]);

      setStories(storiesRes.data || []);
      setArtists(artistsRes.data || []);
      setAlbums(albumsRes.data || []);
    } catch (error) {
      console.error('Failed to fetch stories:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterStories = () => {
    let filtered = stories;

    if (selectedCategory !== 'all') {
      filtered = filtered.filter((s) => s.category === selectedCategory);
    }

    if (searchQuery) {
      filtered = filtered.filter(
        (s) =>
          s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.content?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    setFilteredStories(filtered);
  };

  const getStoriesFromThisDay = () => {
    const today = new Date();
    const monthDay = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const thisDay = stories.filter((s) => {
      const storyDate = new Date(s.createdAt);
      const storyMonthDay = `${String(storyDate.getMonth() + 1).padStart(2, '0')}-${String(storyDate.getDate()).padStart(2, '0')}`;
      return storyMonthDay === monthDay && storyDate.getFullYear() < today.getFullYear();
    });

    return thisDay;
  };

  const calculateWordCount = (content) => {
    if (!content) return 0;
    return content.trim().split(/\s+/).length;
  };

  const resetForm = () => {
    setFormData({
      title: '',
      content: '',
      category: 'discovery',
      artistId: '',
      albumId: '',
      tags: '',
      isPrivate: false,
    });
    setModalMode('create');
    setEditingId(null);
  };

  const handleSaveStory = async () => {
    try {
      const storyData = {
        title: formData.title,
        content: formData.content,
        category: formData.category,
        artistId: formData.artistId ? parseInt(formData.artistId) : null,
        albumId: formData.albumId ? parseInt(formData.albumId) : null,
        tags: formData.tags.split(',').map((t) => t.trim()),
        isPrivate: formData.isPrivate,
      };

      if (modalMode === 'edit' && editingId) {
        await put(`/stories/${editingId}`, storyData);
      } else {
        await post('/stories', storyData);
      }

      await fetchData();
      setShowModal(false);
      resetForm();
    } catch (error) {
      console.error('Failed to save story:', error);
    }
  };

  const handleEditStory = (story) => {
    setFormData({
      title: story.title,
      content: story.content,
      category: story.category,
      artistId: story.artistId ? String(story.artistId) : '',
      albumId: story.albumId ? String(story.albumId) : '',
      tags: Array.isArray(story.tags) ? story.tags.join(', ') : '',
      isPrivate: story.isPrivate || false,
    });
    setModalMode('edit');
    setEditingId(story.id);
    setShowModal(true);
  };

  const handleDeleteStory = async (id) => {
    if (window.confirm('Are you sure you want to delete this story? This action cannot be undone.')) {
      try {
        await del(`/stories/${id}`);
        await fetchData();
      } catch (error) {
        console.error('Failed to delete story:', error);
      }
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold text-white">Your Stories</h1>
          <p className="text-gray-400 mt-1">
            {stories.length === 0 ? '0 stories' : `${filteredStories.length} of ${stories.length} stories`}
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Write Story
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-4">
        {/* Category Filter */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-full whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-accent text-white'
                  : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-3 w-5 h-5 text-gray-500" />
          <input
            type="text"
            placeholder="Search stories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
          />
        </div>
      </div>

      {/* "On This Day" Section */}
      {!loading && filteredStories.length > 0 && selectedCategory === 'all' && searchQuery === '' && getStoriesFromThisDay().length > 0 && (
        <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
          <p className="text-accent font-medium mb-3">On This Day</p>
          <div className="space-y-2">
            {getStoriesFromThisDay().map((story) => {
              const yearsAgo = new Date().getFullYear() - new Date(story.createdAt).getFullYear();
              return (
                <div key={story.id} className="text-gray-300 text-sm">
                  <span className="text-accent font-medium">{yearsAgo} year{yearsAgo !== 1 ? 's' : ''} ago</span>, you wrote: <em>{story.title}</em>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stories List */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : filteredStories.length === 0 ? (
        <div className="text-center py-12">
          <Bookmark className="w-12 h-12 mx-auto mb-3 text-gray-600" />
          <p className="text-gray-400">
            {searchQuery || selectedCategory !== 'all' ? 'No stories match your search. Try adjusting your filters.' : 'No stories found. Create your first one!'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStories.map((story) => {
            const artist = artists.find((a) => a.id === story.artistId);
            const isExpanded = expandedStory === story.id;

            return (
              <div
                key={story.id}
                className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <div
                  onClick={() => setExpandedStory(isExpanded ? null : story.id)}
                  className="space-y-3"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-1 rounded font-medium ${getCategoryColor(story.category)}`}>
                          {story.category}
                        </span>
                        {story.isPrivate && (
                          <div className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-gray-600/20 text-gray-300 font-medium group relative" title="This story is private and not shared with others">
                            <Lock className="w-3 h-3" />
                            <span>Private</span>
                          </div>
                        )}
                      </div>
                      <h3 className="font-semibold text-white text-lg">{story.title}</h3>
                      {artist && (
                        <p className="text-sm text-gray-400 mt-1">by {artist.name}</p>
                      )}
                    </div>
                    <div className="flex items-start gap-2 flex-shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditStory(story);
                        }}
                        className="p-2 hover:bg-blue-500/20 rounded transition-colors"
                        title="Edit story"
                      >
                        <Pencil className="w-4 h-4 text-accent" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteStory(story.id);
                        }}
                        className="p-2 hover:bg-red-500/20 rounded transition-colors"
                        title="Delete story"
                      >
                        <Trash2 className="w-4 h-4 text-warm" />
                      </button>
                      <span className="text-xs text-gray-600 pt-2">
                        {formatDate(story.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Preview */}
                  <p className="text-gray-400 text-sm line-clamp-2">
                    {story.content?.substring(0, 200)}...
                  </p>

                  {/* Tags */}
                  {story.tags && story.tags.length > 0 && (
                    <div className="flex gap-2 flex-wrap">
                      {story.tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-xs bg-blue-500/10 text-blue-300 px-2 py-1 rounded"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-white/10">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-gray-500">
                        {calculateWordCount(story.content)} words
                      </span>
                    </div>
                    <div className="text-gray-300 whitespace-pre-wrap">{story.content}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal isOpen={showModal} onClose={() => {
        setShowModal(false);
        resetForm();
      }}>
        <div className="space-y-4 max-h-96 overflow-y-auto">
          <h2 className="text-2xl font-bold text-white">
            {modalMode === 'edit' ? 'Edit Story' : 'Write a Story'}
          </h2>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Story title"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Category
            </label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
            >
              <option value="discovery">Discovery</option>
              <option value="live">Live</option>
              <option value="people">People</option>
              <option value="places">Places</option>
              <option value="moments">Moments</option>
              <option value="artifacts">Artifacts</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Artist (optional)
            </label>
            <select
              value={formData.artistId}
              onChange={(e) => setFormData({ ...formData, artistId: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
            >
              <option value="">Select an artist</option>
              {artists.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Story Content
            </label>
            <textarea
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Write your story here..."
              rows="5"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={formData.tags}
              onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="e.g., jazz, firsttime, classic"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="private"
              checked={formData.isPrivate}
              onChange={(e) => setFormData({ ...formData, isPrivate: e.target.checked })}
              className="w-4 h-4 rounded"
            />
            <label htmlFor="private" className="text-sm text-gray-300">
              Keep this story private
            </label>
          </div>

          <button
            onClick={handleSaveStory}
            className="w-full bg-accent hover:bg-accent-dark text-white font-medium py-2 rounded transition-colors"
          >
            {modalMode === 'edit' ? 'Update Story' : 'Publish Story'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

export default Stories;
