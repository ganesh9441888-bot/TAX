import React, { useEffect, useState } from 'react';
import { Loader2, LogIn, Save, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { AgeCategory, EmploymentType } from '../lib/taxRules.ts';

export function ProfilePage() {
  const { user, profile, isSampleAccount, updateProfile, openAuthModal, notify } = useApp();

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [panMasked, setPanMasked] = useState(profile?.panMasked ?? '');
  const [ageCategory, setAgeCategory] = useState<AgeCategory>(profile?.ageCategory ?? 'below_60');
  const [employmentType, setEmploymentType] = useState<EmploymentType>(profile?.employmentType ?? 'salaried_private');
  const [isResident, setIsResident] = useState(profile?.isResident ?? true);
  const [cityType, setCityType] = useState<'metro' | 'non_metro'>(profile?.cityType ?? 'metro');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [updatingPw, setUpdatingPw] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPanMasked(profile.panMasked);
      setAgeCategory(profile.ageCategory);
      setEmploymentType(profile.employmentType);
      setIsResident(profile.isResident);
      setCityType(profile.cityType);
    }
  }, [profile]);

  if (!user || !profile) {
    return (
      <div className="max-w-lg mx-auto py-12 text-center space-y-4">
        <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
          Sign in to manage your taxpayer profile
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Your age category, employment sector, and residential status directly affect slab exemptions, standard deductions, and NPS caps.
        </p>
        <button
          onClick={() => openAuthModal('login')}
          className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
        >
          <LogIn className="w-4 h-4" />
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        panMasked: panMasked.trim(),
        ageCategory,
        employmentType,
        isResident,
        cityType,
      });
      notify('Profile updated and tax estimates recalculated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify('New password must be at least 8 characters.', 'error');
      return;
    }
    setUpdatingPw(true);
    try {
      await apiRequest('/api/profile/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update password.', 'error');
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div className="flex items-center gap-4">
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt={profile.fullName}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-display font-bold text-xl flex items-center justify-center">
            {profile.fullName.charAt(0).toUpperCase()}
          </div>
        )}
        <div>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {profile.fullName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user.email} {isSampleAccount ? '· Sample Taxpayer Sandbox' : ''}
          </p>
        </div>
      </div>

      {/* Taxpayer Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
      >
        <div>
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Taxpayer Details
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            We do not require your real PAN number or bank account credentials. Enter a masked label only if helpful on exported PDFs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-pan" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Masked PAN Label (optional)
            </label>
            <input
              id="prof-pan"
              type="text"
              maxLength={20}
              placeholder="e.g. ABCDE****F"
              value={panMasked}
              onChange={(e) => setPanMasked(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-age" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Age Category
            </label>
            <select
              id="prof-age"
              value={ageCategory}
              onChange={(e) => setAgeCategory(e.target.value as AgeCategory)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="below_60">Below 60 Years</option>
              <option value="senior_60_79">Senior Citizen (60–79 Years)</option>
              <option value="super_senior_80_plus">Super Senior Citizen (80+ Years)</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-emp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Employment Type
            </label>
            <select
              id="prof-emp"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="salaried_private">Salaried (Private Sector)</option>
              <option value="salaried_govt">Salaried (Government)</option>
              <option value="self_employed">Self-Employed / Business</option>
              <option value="pensioner">Pensioner</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-res" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Residential Status
            </label>
            <select
              id="prof-res"
              value={isResident ? 'resident' : 'nri'}
              onChange={(e) => setIsResident(e.target.value === 'resident')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="resident">Resident Individual (eligible for 87A rebate)</option>
              <option value="nri">Non-Resident Indian (NRI)</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Primary City Type
            </label>
            <select
              id="prof-city"
              value={cityType}
              onChange={(e) => setCityType(e.target.value as 'metro' | 'non_metro')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="metro">Metro (Delhi, Mumbai, Kolkata, Chennai)</option>
              <option value="non_metro">Non-Metro City</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Profile Changes
        </button>
      </form>

      {/* Password Security Section */}
      <form
        onSubmit={handlePasswordChange}
        className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Update Password
          </h3>
        </div>
        {isSampleAccount ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Password changes are disabled on the shared sample taxpayer account. Register a personal account to test password updates.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pw-curr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Current Password
                </label>
                <input
                  id="pw-curr"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  New Password (min 8 chars)
                </label>
                <input
                  id="pw-new"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={updatingPw}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {updatingPw && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Update Password
            </button>
          </>
        )}
      </form>
    </div>
  );
}
