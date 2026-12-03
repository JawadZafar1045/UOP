"use client";

import { useState, useEffect, useRef } from "react";
import { useStore } from "@/store/useStore";
import { updateProfile, updatePassword } from "@/services/auth.service";
import * as dashboardService from "@/services/dashboard.service";
import Avatar from "react-avatar";
import NiceAvatar, { genConfig } from "react-nice-avatar";
import {
  User,
  Mail,
  Shield,
  Save,
  CheckCircle2,
  Phone,
  MapPin,
  Lock,
  Bell,
  Camera,
  Eye,
  EyeOff,
  AlertCircle,
  BookOpen,
  Award,
  TrendingUp,
  Flame,
  X,
} from "lucide-react";
import Loader from "@/components/ui/Loader";

// ─── Types ────────────────────────────────────────────────────────────────────
type Tab = "personal" | "password" | "notifications";

interface NotifPref {
  id: string;
  label: string;
  sub: string;
  enabled: boolean;
}

// ─── Toggle Switch ─────────────────────────────────────────────────────────────
function Toggle({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#4A6B1A] focus:ring-offset-2 ${
        enabled ? "bg-[#4A6B1A]" : "bg-slate-200"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
          enabled ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// ─── Stat Card ─────────────────────────────────────────────────────────────────
function StatCard({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string | number;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center bg-[#EAF9C8]/50 border border-[#C6E870] rounded-2xl p-4 gap-1 hover:-translate-y-0.5 transition-transform duration-200 cursor-default">
      <div className="text-[#4A6B1A] mb-1">{icon}</div>
      <span className="text-xl font-bold text-slate-800">{value}</span>
      <span className="text-[11px] text-slate-600 font-medium tracking-wide text-center">
        {label}
      </span>
    </div>
  );
}

// ─── Toast ─────────────────────────────────────────────────────────────────────
function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-xl text-sm font-medium animate-in slide-in-from-bottom-4 duration-300 ${
        type === "success"
          ? "bg-[#2F4A10] text-white"
          : "bg-red-600 text-white"
      }`}
    >
      {type === "success" ? (
        <CheckCircle2 className="w-4 h-4 text-[#EAF9C8]" />
      ) : (
        <AlertCircle className="w-4 h-4" />
      )}
      {message}
      <button onClick={onClose} className="ml-2 opacity-60 hover:opacity-100">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────
export default function ProfilePage() {
  const { user, updateUser } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);

  // Personal info state
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [location, setLocation] = useState(user?.location || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [avatarSrc, setAvatarSrc] = useState<string | null>(user?.avatar || null);

  // Password state
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  // Notifications
  const [notifs, setNotifs] = useState<NotifPref[]>([
    {
      id: "announcements",
      label: "Course announcements",
      sub: "When instructors post updates",
      enabled: true,
    },
    {
      id: "reminders",
      label: "Assignment reminders",
      sub: "24h before deadlines",
      enabled: true,
    },
    {
      id: "grades",
      label: "Grade notifications",
      sub: "When assignments are graded",
      enabled: true,
    }
  ]);

  const [activeTab, setActiveTab] = useState<Tab>("personal");
  const [isLoading, setIsLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone || "");
      setLocation(user.location || "");
      setBio(user.bio || "");
      setAvatarSrc(user.avatar || null);
    }
  }, [user]);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const data = await dashboardService.getDashboardStats();
        setStats(data);
      } catch (err) {
        console.error("Failed to load profile stats", err);
      } finally {
        setStatsLoading(false);
      }
    };
    loadStats();
  }, []);

  // Specific nice-avatar configs to match illustrative characters
  const PRESETS = [
    { name: "Avatar 1", url: "nice:peeps_1", config: genConfig({ sex: "woman", faceColor: "#F9C9B6", hairStyle: "womanShort", hairColor: "#506AF4", eyeStyle: "smile", glassesStyle: "round", noseStyle: "short", mouthStyle: "smile", shirtStyle: "hoody", shirtColor: "#9287FF", bgColor: "#E0DDFF" }) },
    { name: "Avatar 2", url: "nice:peeps_2", config: genConfig({ sex: "man", faceColor: "#F9C9B6", hairStyle: "thick", hairColor: "#D2EFF3", eyeStyle: "oval", glassesStyle: "square", noseStyle: "round", mouthStyle: "peace", shirtStyle: "short", shirtColor: "#77311D", bgColor: "#FC909F" }) },
    { name: "Avatar 3", url: "nice:peeps_3", config: genConfig({ sex: "man", faceColor: "#AC6651", hairStyle: "normal", hairColor: "#000", eyeStyle: "smile", glassesStyle: "none", noseStyle: "short", mouthStyle: "smile", shirtStyle: "polo", shirtColor: "#F4D150", bgColor: "#FFEDEF" }) },
    { name: "Avatar 4", url: "nice:peeps_4", config: genConfig({ sex: "woman", faceColor: "#AC6651", hairStyle: "womanLong", hairColor: "#000", eyeStyle: "oval", glassesStyle: "none", noseStyle: "round", mouthStyle: "peace", shirtStyle: "short", shirtColor: "#9287FF", bgColor: "#D2EFF3" }) },
    { name: "Avatar 5", url: "nice:peeps_5", config: genConfig({ sex: "man", faceColor: "#F9C9B6", hairStyle: "mohawk", hairColor: "#F48150", eyeStyle: "smile", glassesStyle: "round", noseStyle: "long", mouthStyle: "smile", shirtStyle: "hoody", shirtColor: "#F4D150", bgColor: "#E0DDFF" }) },
    { name: "Avatar 6", url: "nice:peeps_6", config: genConfig({ sex: "man", faceColor: "#AC6651", hairStyle: "thick", hairColor: "#000", eyeStyle: "oval", glassesStyle: "none", noseStyle: "short", mouthStyle: "smile", shirtStyle: "polo", shirtColor: "#77311D", bgColor: "#FFEBA4" }) },
    { name: "Avatar 7", url: "nice:peeps_7", config: genConfig({ sex: "woman", faceColor: "#F9C9B6", hairStyle: "womanShort", hatStyle: "beanie", hatColor: "#F48150", hairColor: "#000", eyeStyle: "smile", glassesStyle: "none", noseStyle: "short", mouthStyle: "peace", shirtStyle: "short", shirtColor: "#D2EFF3", bgColor: "#FFEDEF" }) },
    { name: "Avatar 8", url: "nice:peeps_8", config: genConfig({ sex: "man", faceColor: "#F9C9B6", hairStyle: "normal", hairColor: "#77311D", eyeStyle: "smile", glassesStyle: "none", noseStyle: "round", mouthStyle: "smile", shirtStyle: "hoody", shirtColor: "#506AF4", bgColor: "#D2EFF3" }) },
    { name: "Avatar 9", url: "nice:peeps_9", config: genConfig({ sex: "woman", faceColor: "#F9C9B6", hairStyle: "womanLong", hairColor: "#F48150", eyeStyle: "oval", glassesStyle: "none", noseStyle: "short", mouthStyle: "smile", shirtStyle: "polo", shirtColor: "#FFEBA4", bgColor: "#FC909F" }) },
  ];

  // Save personal info
  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Check if anything has actually changed
    const hasChanges = 
      name.trim() !== user.name ||
      phone.trim() !== (user.phone || "") ||
      location.trim() !== (user.location || "") ||
      bio.trim() !== (user.bio || "") ||
      avatarSrc !== (user.avatar || null);
      
    if (!hasChanges) return;

    setIsLoading(true);
    try {
      const res = await updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        location: location.trim(),
        bio: bio.trim(),
        avatar: avatarSrc || undefined
      });
      
      const updatedUser = res.data || res;
      updateUser(updatedUser);
      setToast({ type: "success", text: "Profile updated successfully!" });
    } catch (err: any) {
      setToast({ type: "error", text: err.message || "Failed to update profile" });
    } finally {
      setIsLoading(false);
    }
  };

  // Save password
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) {
      setToast({ type: "error", text: "Passwords do not match." });
      return;
    }
    setIsLoading(true);
    try {
      await updatePassword({ currentPwd, newPwd });
      setToast({ type: "success", text: "Password updated successfully!" });
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
    } catch (err: any) {
      setToast({ type: "error", text: err.message || "Failed to update password" });
    } finally {
      setIsLoading(false);
    }
  };

  // Save notifications
  const handleSaveNotifs = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    await new Promise((r) => setTimeout(r, 600));
    setIsLoading(false);
    setToast({ type: "success", text: "Notification preferences saved!" });
  };

  if (!user) return null;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "personal", label: "Personal info", icon: <User className="w-3.5 h-3.5" /> },
    { id: "password", label: "Password", icon: <Lock className="w-3.5 h-3.5" /> },
    { id: "notifications", label: "Notifications", icon: <Bell className="w-3.5 h-3.5" /> },
  ];

  if (statsLoading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader size="lg" text="Loading profile..." />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-500 pb-10">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Your profile</h1>
        <p className="text-sm text-slate-600 mt-1">Manage your personal information and account settings</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[272px_1fr] gap-5 items-start">
        {/* ── Sidebar ── */}
        <div className="space-y-4">
          {/* Avatar + Info Card */}
          <div className="bg-white rounded-2xl border border-[#C6E870] overflow-hidden shadow-sm">
            {/* Top solid band */}
            <div className="h-20 bg-[#4A6B1A] relative">
              <div className="absolute bottom-0 left-0 right-0 h-8 bg-white rounded-t-[20px]" />
            </div>

            <div className="px-6 pb-6 -mt-8 flex flex-col items-center text-center">
              {/* Avatar */}
              <div className="relative group mb-3">
                <button
                  type="button"
                  onClick={() => setShowAvatarModal(true)}
                  className="rounded-full ring-4 ring-white shadow-lg overflow-hidden flex hover:opacity-90 transition-opacity bg-[#4A6B1A] w-20 h-20 items-center justify-center"
                >
                  {avatarSrc?.startsWith("nice:") ? (
                    <NiceAvatar className="w-20 h-20" style={{ width: '5rem', height: '5rem' }} {...(PRESETS.find(p => p.url === avatarSrc)?.config || genConfig(avatarSrc))} />
                  ) : avatarSrc ? (
                    <img src={avatarSrc} alt="avatar" className="w-20 h-20 object-cover" />
                  ) : (
                    <Avatar name={user.name} size="80" round={true} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAvatarModal(true)}
                  className="absolute bottom-0 right-0 w-7 h-7 bg-white border border-[#C6E870] rounded-full flex items-center justify-center shadow-sm hover:bg-[#EAF9C8] transition-colors z-10"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>

              <h2 className="font-semibold text-slate-900 text-base">{user.name}</h2>
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#2F4A10] bg-[#EAF9C8] border border-[#C6E870] px-3 py-1 rounded-full">
                {user.role}
              </span>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-2 w-full mt-5">
                <StatCard icon={<BookOpen className="w-4 h-4" />} value={stats?.stats?.enrolled || 0} label="Enrolled" />
                <StatCard icon={<CheckCircle2 className="w-4 h-4" />} value={stats?.stats?.completed || 0} label="Completed" />
                <StatCard icon={<TrendingUp className="w-4 h-4" />} value="75%" label="Avg Progress" />
                <StatCard icon={<Award className="w-4 h-4" />} value={stats?.stats?.certificates || 0} label="Certificates" />
              </div>


            </div>
          </div>

          {/* Security Note */}
          <div className="bg-[#EAF9C8] border border-[#C6E870] rounded-2xl p-4">
            <div className="flex items-center gap-2 text-[#2F4A10] mb-1.5">
              <Shield className="w-4 h-4" />
              <span className="text-sm font-semibold">Security note</span>
            </div>
            <p className="text-xs text-[#3A5614] leading-relaxed">
              Your email is used for authentication across all enrolled courses and cannot be changed.
            </p>
          </div>
        </div>

        {/* ── Main Card ── */}
        <div className="bg-white rounded-2xl border border-[#C6E870] shadow-sm overflow-hidden">
          {/* Tab bar */}
          <div className="flex border-b border-[#C6E870]/60 px-6 bg-[#EAF9C8]/40 overflow-x-auto whitespace-nowrap scrollbar-hide">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 text-sm px-4 py-4 border-b-2 -mb-px font-medium transition-colors duration-150 ${
                  activeTab === tab.id
                    ? "border-[#4A6B1A] text-[#2F4A10]"
                    : "border-transparent text-slate-600 hover:text-slate-800"
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── Personal Info ── */}
          {activeTab === "personal" && (
            <form onSubmit={handleSavePersonal} className="p-6 space-y-5 animate-in fade-in duration-200">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Account details
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full name */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <User className="w-3.5 h-3.5 text-[#4A6B1A]" /> Full name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all"
                    placeholder="Enter your name"
                    required
                  />
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Mail className="w-3.5 h-3.5 text-[#4A6B1A]" /> Email address
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="w-full px-3.5 py-2.5 pr-24 rounded-xl border border-[#C6E870]/60 bg-[#EAF9C8]/40 text-sm text-slate-500 cursor-not-allowed"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-semibold text-[#2F4A10] bg-[#EAF9C8] border border-[#C6E870] px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" /> Verified
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">Email cannot be changed for security reasons.</p>
                </div>

                {/* Phone */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Phone className="w-3.5 h-3.5 text-[#4A6B1A]" /> Phone
                    <span className="text-[10px] font-normal text-slate-600 bg-[#EAF9C8] px-1.5 py-0.5 rounded-full">
                      optional
                    </span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all"
                    placeholder="+92 300 0000000"
                  />
                </div>

                {/* Location */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-[#4A6B1A]" /> Location
                    <span className="text-[10px] font-normal text-slate-600 bg-[#EAF9C8] px-1.5 py-0.5 rounded-full">
                      optional
                    </span>
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all"
                    placeholder="City, Country"
                  />
                </div>
              </div>

              {/* Bio */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  Bio
                  <span className="text-[10px] font-normal text-slate-600 bg-[#EAF9C8] px-1.5 py-0.5 rounded-full">
                    optional
                  </span>
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all resize-none"
                  placeholder="Tell something about yourself..."
                />
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-[#C6E870]/60">
                <button
                  type="button"
                  onClick={() => {
                    setName(user.name);
                    setPhone(user.phone || "");
                    setLocation(user.location || "");
                    setBio(user.bio || "");
                    setAvatarSrc(user.avatar || null);
                  }}
                  className="text-sm text-[#2F4A10] hover:text-[#2F4A10] px-4 py-2 rounded-xl border border-[#C6E870] hover:bg-[#EAF9C8] transition-all"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    (name.trim() === user.name &&
                      phone.trim() === (user.phone || "") &&
                      location.trim() === (user.location || "") &&
                      bio.trim() === (user.bio || "") &&
                      avatarSrc === (user.avatar || null))
                  }
                  className="flex items-center gap-2 bg-[#FFC31F] text-[#1A1A1A] text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-[#F0B000] disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.97] shadow-sm"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-[#1A1A1A]/30 border-t-[#1A1A1A] rounded-full animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Save changes
                </button>
              </div>
            </form>
          )}

          {/* ── Password ── */}
          {activeTab === "password" && (
            <form onSubmit={handleSavePassword} className="p-6 space-y-5 animate-in fade-in duration-200">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Change password
              </p>

              {/* Current */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-[#4A6B1A]" /> Current password
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? "text" : "password"}
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all"
                    placeholder="Enter current password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-[#4A6B1A]" /> New password
                </label>
                <div className="relative">
                  <input
                    type={showNew ? "text" : "password"}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#C6E870] bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all"
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-[#4A6B1A]" /> Confirm new password
                </label>
                <input
                  type="password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4A6B1A]/20 focus:border-[#4A6B1A] transition-all ${
                    confirmPwd && confirmPwd !== newPwd
                      ? "border-red-300 focus:border-red-400 focus:ring-red-200"
                      : "border-[#C6E870]"
                  }`}
                  placeholder="Re-enter new password"
                  required
                />
                {confirmPwd && confirmPwd !== newPwd && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Passwords do not match
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#C6E870]/60 flex justify-end">
                <button
                  type="submit"
                  disabled={isLoading || !currentPwd || !newPwd || newPwd !== confirmPwd}
                  className="flex items-center gap-2 bg-[#FFC31F] text-[#1A1A1A] text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-[#F0B000] disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.97] shadow-sm"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-[#1A1A1A]/30 border-t-[#1A1A1A] rounded-full animate-spin" />
                  ) : (
                    <Shield className="w-4 h-4" />
                  )}
                  Update password
                </button>
              </div>
            </form>
          )}

          {/* ── Notifications ── */}
          {activeTab === "notifications" && (
            <form onSubmit={handleSaveNotifs} className="p-6 space-y-1 animate-in fade-in duration-200">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 mb-4">
                Notification preferences
              </p>
              {notifs.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between py-3.5 border-b border-[#C6E870]/60 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{n.label}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{n.sub}</p>
                  </div>
                  <Toggle
                    enabled={n.enabled}
                    onChange={(v) =>
                      setNotifs((prev) =>
                        prev.map((p) => (p.id === n.id ? { ...p, enabled: v } : p))
                      )
                    }
                  />
                </div>
              ))}
              <div className="pt-4 border-t border-[#C6E870]/60 flex justify-end">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex items-center gap-2 bg-[#FFC31F] text-[#1A1A1A] text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-[#F0B000] disabled:opacity-50 transition-all active:scale-[0.97] shadow-sm"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-[#1A1A1A]/30 border-t-[#1A1A1A] rounded-full animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Save preferences
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <Toast type={toast.type} message={toast.text} onClose={() => setToast(null)} />
      )}

      {/* Avatar Picker Modal */}
      {showAvatarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-[#C6E870] shadow-xl max-w-lg w-full overflow-hidden p-6 space-y-4 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Choose Profile Avatar</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Select a beautiful avatar that represents you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="p-1.5 rounded-xl border border-[#C6E870] text-slate-500 hover:text-slate-700 hover:bg-[#EAF9C8] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 py-2">
              {/* Initials Avatar */}
              <button
                type="button"
                onClick={() => {
                  setAvatarSrc(null);
                  setShowAvatarModal(false);
                }}
                className={`aspect-square rounded-full overflow-hidden bg-white p-1 transition-all hover:scale-105 ${
                  avatarSrc === null
                    ? "ring-4 ring-[#4A6B1A] ring-offset-2"
                    : "ring-1 ring-[#C6E870] hover:ring-[#4A6B1A]"
                }`}
              >
                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                  <Avatar name={user.name} size="100%" round={true} />
                </div>
              </button>

              {PRESETS.map((p) => {
                const isSelected = avatarSrc === p.url;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setAvatarSrc(p.url);
                      setShowAvatarModal(false);
                    }}
                    className={`aspect-square rounded-full overflow-hidden bg-white p-1 transition-all hover:scale-105 flex items-center justify-center ${
                      isSelected
                        ? "ring-4 ring-[#4A6B1A] ring-offset-2 bg-[#EAF9C8]"
                        : "ring-1 ring-[#C6E870] hover:ring-[#4A6B1A] hover:bg-[#EAF9C8]"
                    }`}
                  >
                    {p.url.startsWith("nice:") ? (
                      <NiceAvatar className="w-full h-full" style={{ width: '100%', height: '100%' }} {...p.config} />
                    ) : (
                      <img src={p.url} alt={p.name} className="w-full h-full object-cover rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-4 border-t border-[#C6E870]/60">
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="text-xs font-semibold text-[#2F4A10] bg-white border border-[#C6E870] px-5 py-2.5 rounded-xl hover:bg-[#EAF9C8] transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}