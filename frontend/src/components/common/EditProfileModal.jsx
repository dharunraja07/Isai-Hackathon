import { Camera, Lock, MoreVertical, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import Button from './Button';
import Modal from './Modal';

const ROLE_LABELS = {
  Admin: 'Administrator',
  Manager: 'Manager',
  Artisan: 'Artisan',
};

function isValidPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  return /^[+\d\s\-().]{7,20}$/.test(phone) && digits.length >= 7;
}

export default function EditProfileModal({ isOpen, onClose, targetUser = null, onSaved = null }) {
  const { user: currentUser, updateUser } = useAuth();
  const isAdminEditingOther = Boolean(
    targetUser && (targetUser.id || targetUser._id) !== (currentUser?.id || currentUser?._id)
  );
  const activeUser = targetUser || currentUser;
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const activeUserId = activeUser?.id || activeUser?._id || '';

  useEffect(() => {
    if (isOpen && activeUser) {
      setFormData({
        name: activeUser.name || '',
        phone: activeUser.phone || '',
        email: activeUser.email || '',
        address: activeUser.address || '',
      });
      setError('');
      setSuccess('');
      setMoreOpen(false);
    }
    // Only reset form/messages when modal opens or target user changes, not on save re-render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeUserId]);

  async function handlePictureChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMoreOpen(false);
    setError('');
    setSuccess('');

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPEG, PNG, WEBP, or GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile picture must be 5MB or smaller.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const payload = new FormData();
      payload.append('image', file);
      const endpoint = isAdminEditingOther
        ? `/auth/users/${targetUser.id || targetUser._id}/profile-picture`
        : '/auth/me/profile-picture';
      const res = await api.post(endpoint, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedUser = res.data?.data?.user;
      if (updatedUser) {
        if (!isAdminEditingOther) updateUser(updatedUser);
        if (onSaved) onSaved(updatedUser);
      }
      setSuccess('Profile picture updated successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload profile picture.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleRemovePicture() {
    setMoreOpen(false);
    setError('');
    setSuccess('');
    setUploading(true);
    try {
      const endpoint = isAdminEditingOther
        ? `/auth/users/${targetUser.id || targetUser._id}`
        : '/auth/me';
      const res = await api.patch(endpoint, { profilePicture: '' });
      const updatedUser = res.data?.data?.user;
      if (updatedUser) {
        if (!isAdminEditingOther) updateUser(updatedUser);
        if (onSaved) onSaved(updatedUser);
      }
      setSuccess('Profile picture removed.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove profile picture.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const name = formData.name.trim();
    const phone = formData.phone.trim();
    const email = formData.email.trim().toLowerCase();
    const address = formData.address.trim();

    if (name.length < 2 || name.length > 80) {
      setError('Name must be between 2 and 80 characters.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      setError('Please enter a valid mobile number (at least 7 digits).');
      return;
    }
    if (address.length > 300) {
      setError('Address cannot exceed 300 characters.');
      return;
    }

    setSaving(true);
    try {
      const endpoint = isAdminEditingOther
        ? `/auth/users/${targetUser.id || targetUser._id}`
        : '/auth/me';
      const res = await api.patch(endpoint, { name, phone, email, address });
      const updatedUser = res.data?.data?.user;
      if (updatedUser) {
        if (!isAdminEditingOther) updateUser(updatedUser);
        if (onSaved) onSaved(updatedUser);
      }
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isAdminEditingOther ? `Edit User Profile: ${activeUser?.name || ''}` : 'Edit Profile'}
      size="md"
    >
      <div className="space-y-5">
        {/* Profile Header + Picture + More Menu */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F0E9DC]/65 border border-[#E3D8C8]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 rounded-full overflow-hidden bg-[#8B4513]/15 text-[#8B4513] flex items-center justify-center text-lg font-bold border border-[#D4A373] shrink-0">
              {activeUser?.profilePicture ? (
                <img
                  src={activeUser.profilePicture}
                  alt={activeUser.name || 'Profile'}
                  className="w-full h-full object-cover"
                />
              ) : (
                activeUser?.name?.charAt(0)?.toUpperCase() || 'A'
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#292524] truncate">{activeUser?.name}</p>
              <p className="text-xs text-[#78716C] truncate">{activeUser?.email}</p>
              <span className="mt-1 inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#8B4513]/15 text-[#8B4513]">
                {ROLE_LABELS[activeUser?.role] || activeUser?.role}
              </span>
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-xs font-medium text-[#292524] hover:border-[#D4A373] disabled:opacity-50 cursor-pointer"
            >
              <MoreVertical className="w-3.5 h-3.5 text-[#8B4513]" />
              <span>{uploading ? 'Uploading...' : 'More'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePictureChange}
              className="hidden"
            />

            {moreOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-[#FFFCF5] border border-[#E3D8C8] rounded-xl shadow-lg p-1.5 z-30 text-xs">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#292524] hover:bg-[#F0E9DC] cursor-pointer text-left"
                >
                  <Upload className="w-3.5 h-3.5 text-[#8B4513]" />
                  <span>{activeUser?.profilePicture ? 'Change Profile Picture' : 'Upload Profile Picture'}</span>
                </button>
                {activeUser?.profilePicture && (
                  <button
                    type="button"
                    onClick={handleRemovePicture}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#DC2626] hover:bg-red-50 cursor-pointer text-left"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Profile Picture</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
            {error}
          </div>
        )}
        {success && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#52796F]/10 border border-[#52796F]/30 text-xs text-[#52796F]">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-[#78716C] mb-1">
                Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="block text-xs font-medium text-[#78716C] mb-1">
                Mobile Number
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={20}
                value={formData.phone}
                onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="9876543210"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="profile-email" className="block text-xs font-medium text-[#78716C] mb-1">
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="profile-role" className="block text-xs font-medium text-[#78716C] mb-1">
                Role (Read-Only)
              </label>
              <div className="relative">
                <input
                  id="profile-role"
                  type="text"
                  readOnly
                  disabled
                  value={ROLE_LABELS[activeUser?.role] || activeUser?.role || ''}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC]/70 text-sm font-medium text-[#78716C] cursor-not-allowed"
                />
                <Lock className="w-3.5 h-3.5 text-[#78716C] absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
              <p className="mt-1 text-[11px] text-[#78716C]">
                Assigned by your account role and cannot be changed.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="profile-address" className="block text-xs font-medium text-[#78716C] mb-1">
              Address
            </label>
            <textarea
              id="profile-address"
              rows={2}
              maxLength={300}
              value={formData.address}
              onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
              placeholder="Village / Town, District, State"
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B4513] hover:underline cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Upload Photo
            </button>
            <div className="flex gap-2">
              <Button type="submit" loading={saving}>
                Save Profile
              </Button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
