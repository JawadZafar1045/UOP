"use client";

import { useEffect, useState, useMemo, use } from "react";
import { useStore } from "@/store/useStore";
import { useLmsStore } from "@/store/lmsStore";
import * as lmsService from "@/services/lms.service";
import Loader from "@/components/ui/Loader";
import Link from "next/link";
import {
  ChevronLeft,
  Video,
  Play,
  CheckCircle2,
  Clock,
  BookOpen,
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  Sparkles,
  Search,
  FileText,
  Check,
  Film,
  Layers,
  HelpCircle,
  X,
  Share2,
} from "lucide-react";

interface ResourceItem {
  title: string;
  url: string;
  type?: string;
}

interface VideoLecture {
  _id: string;
  courseId: string;
  title: string;
  description?: string;
  moduleName?: string;
  videoUrl: string;
  youtubeVideoId?: string;
  durationMinutes?: number;
  order?: number;
  notes?: string;
  resources?: ResourceItem[];
  isPublished?: boolean;
  isCompleted?: boolean;
  completedCount?: number;
  createdAt?: string;
}

function extractYouTubeId(url: string): string {
  if (!url) return "";
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? match[2] : "";
}

export default function CourseVideoLecturesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const courseId = resolvedParams.id;
  const { user } = useStore();
  const { currentCourse, fetchCourse } = useLmsStore();

  const isTeacherOrAdmin = user?.role === "teacher" || user?.role === "admin";

  const [lectures, setLectures] = useState<VideoLecture[]>([]);
  const [activeLecture, setActiveLecture] = useState<VideoLecture | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedModule, setSelectedModule] = useState<string>("All");

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingLecture, setEditingLecture] = useState<VideoLecture | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingProgress, setIsTogglingProgress] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    videoUrl: "",
    moduleName: "",
    durationMinutes: 15,
    description: "",
    notes: "",
    isPublished: true,
    resources: [] as ResourceItem[],
  });

  const [newResource, setNewResource] = useState({ title: "", url: "" });

  const loadLectures = async () => {
    try {
      setIsLoading(true);
      const res = await lmsService.getVideoLectures(courseId);
      const data: VideoLecture[] = Array.isArray(res) ? res : res?.data || [];
      setLectures(data);
      if (data.length > 0) {
        // If activeLecture exists in new list, maintain it; otherwise select first
        setActiveLecture((prev) => {
          if (!prev) return data[0];
          const found = data.find((l) => l._id === prev._id);
          return found || data[0];
        });
      } else {
        setActiveLecture(null);
      }
    } catch (err) {
      console.error("Failed to load video lectures:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCourse(courseId);
    loadLectures();
  }, [courseId]);

  // Modules list for filtering
  const modulesList = useMemo(() => {
    const mods = new Set<string>();
    lectures.forEach((l) => {
      if (l.moduleName) mods.add(l.moduleName);
    });
    return ["All", ...Array.from(mods)];
  }, [lectures]);

  // Filtered lectures
  const filteredLectures = useMemo(() => {
    return lectures.filter((l) => {
      const matchesSearch =
        l.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (l.description && l.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.moduleName && l.moduleName.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesModule = selectedModule === "All" || l.moduleName === selectedModule;
      return matchesSearch && matchesModule;
    });
  }, [lectures, searchQuery, selectedModule]);

  // Active lecture index and navigation
  const activeIndex = useMemo(() => {
    if (!activeLecture) return -1;
    return filteredLectures.findIndex((l) => l._id === activeLecture._id);
  }, [activeLecture, filteredLectures]);

  const handleNextLecture = () => {
    if (activeIndex >= 0 && activeIndex < filteredLectures.length - 1) {
      setActiveLecture(filteredLectures[activeIndex + 1]);
    }
  };

  const handlePrevLecture = () => {
    if (activeIndex > 0) {
      setActiveLecture(filteredLectures[activeIndex - 1]);
    }
  };

  // Progress Toggle
  const handleToggleProgress = async () => {
    if (!activeLecture || isTogglingProgress) return;
    setIsTogglingProgress(true);
    try {
      const res = await lmsService.toggleVideoLectureProgress(courseId, activeLecture._id);
      const newStatus = res?.isCompleted ?? !activeLecture.isCompleted;
      
      setLectures((prev) =>
        prev.map((l) =>
          l._id === activeLecture._id ? { ...l, isCompleted: newStatus } : l
        )
      );
      setActiveLecture((prev) => (prev ? { ...prev, isCompleted: newStatus } : null));
    } catch (err: any) {
      alert(err?.message || "Failed to update lecture progress");
    } finally {
      setIsTogglingProgress(false);
    }
  };

  // Open Create/Edit Modal
  const handleOpenCreateModal = () => {
    setEditingLecture(null);
    setFormData({
      title: "",
      videoUrl: "",
      moduleName: "Module 1",
      durationMinutes: 20,
      description: "",
      notes: "",
      isPublished: true,
      resources: [],
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (lec: VideoLecture, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingLecture(lec);
    setFormData({
      title: lec.title,
      videoUrl: lec.videoUrl,
      moduleName: lec.moduleName || "General",
      durationMinutes: lec.durationMinutes || 15,
      description: lec.description || "",
      notes: lec.notes || "",
      isPublished: lec.isPublished !== false,
      resources: lec.resources || [],
    });
    setShowModal(true);
  };

  const handleDeleteLecture = async (lecId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this video lecture?")) return;
    try {
      await lmsService.deleteVideoLecture(courseId, lecId);
      await loadLectures();
    } catch (err: any) {
      alert(err?.message || "Failed to delete video lecture");
    }
  };

  const handleSaveLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.videoUrl) {
      alert("Please provide lecture title and video URL.");
      return;
    }
    setIsSaving(true);
    try {
      if (editingLecture) {
        await lmsService.updateVideoLecture(courseId, editingLecture._id, formData);
      } else {
        await lmsService.createVideoLecture(courseId, formData);
      }
      setShowModal(false);
      await loadLectures();
    } catch (err: any) {
      alert(err?.message || "Failed to save video lecture");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddResource = () => {
    if (!newResource.title || !newResource.url) return;
    setFormData((prev) => ({
      ...prev,
      resources: [...prev.resources, { title: newResource.title, url: newResource.url, type: "link" }],
    }));
    setNewResource({ title: "", url: "" });
  };

  const handleRemoveResource = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      resources: prev.resources.filter((_, i) => i !== index),
    }));
  };

  // Computed Progress
  const completedLecturesCount = lectures.filter((l) => l.isCompleted).length;
  const progressPercent = lectures.length > 0 ? Math.round((completedLecturesCount / lectures.length) * 100) : 0;
  const totalDurationMinutes = lectures.reduce((sum, l) => sum + (l.durationMinutes || 0), 0);

  // Active Lecture Embed URL
  const activeYtId = activeLecture ? activeLecture.youtubeVideoId || extractYouTubeId(activeLecture.videoUrl) : "";

  return (
    <div className="min-h-screen bg-[#EAF9C8]/30 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        
        {/* Top Header Section */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <Link
              href={`/lms/courses/${courseId}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#C6E870] text-[#2F4A10] text-sm font-bold rounded-xl shadow-sm hover:bg-[#EAF9C8] transition-all group active:scale-[0.98]"
            >
              <ChevronLeft className="w-4 h-4 transform group-hover:-translate-x-0.5 transition-transform" />
              Back to Course
            </Link>

            {isTeacherOrAdmin && (
              <button
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FFC31F] hover:bg-[#F0B000] text-[#1A1A1A] text-sm font-bold rounded-xl shadow-md hover:shadow-lg active:scale-[0.98] transition-all"
              >
                <Plus className="w-4 h-4" />
                Add Video Lecture
              </button>
            )}
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#C6E870] pb-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                {currentCourse?.title ? `${currentCourse.title} - Video Lectures` : "Course Video Lectures"}
              </h1>
              <p className="text-slate-600 mt-1 text-[15px]">
                Watch video lectures, tutorials, and track your learning progress.
              </p>
            </div>

            {/* Clean Stats Badges */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-[#C6E870] rounded-xl text-slate-700 text-xs font-semibold shadow-sm">
                <Film className="w-4 h-4 text-[#4A6B1A]" />
                <span>{lectures.length} Lectures</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-[#C6E870] rounded-xl text-slate-700 text-xs font-semibold shadow-sm">
                <Clock className="w-4 h-4 text-[#4A6B1A]" />
                <span>{totalDurationMinutes} mins</span>
              </div>
              {!isTeacherOrAdmin && lectures.length > 0 && (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#EAF9C8] border border-[#C6E870] rounded-xl text-[#2F4A10] text-xs font-bold shadow-sm">
                  <CheckCircle2 className="w-4 h-4 text-[#4A6B1A]" />
                  <span>{progressPercent}% Done</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main Content Layout */}
        {isLoading ? (
          <div className="min-h-[400px] flex items-center justify-center">
            <Loader size="lg" text="Loading video lectures..." />
          </div>
        ) : lectures.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#C6E870] p-12 text-center flex flex-col items-center justify-center shadow-sm">
            <div className="w-20 h-20 bg-[#EAF9C8] rounded-2xl flex items-center justify-center text-[#4A6B1A] mb-4 border border-[#C6E870]">
              <Video className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">No Video Lectures Added Yet</h3>
            <p className="text-slate-600 text-sm max-w-md mb-6">
              {isTeacherOrAdmin
                ? "Upload or embed your first YouTube video lecture (listed or unlisted) for this course to help students study visually."
                : "Your instructor hasn't uploaded any video lectures for this major yet. Check back soon!"}
            </p>
            {isTeacherOrAdmin && (
              <button
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#FFC31F] hover:bg-[#F0B000] text-[#1A1A1A] font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                Add First Video Lecture
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* ======================================================== */}
            {/* SIDEBAR PLAYLIST LAYOUT (Side-by-side)                    */}
            {/* ======================================================== */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Player & Active Lecture Details (8 cols) */}
              <div className="lg:col-span-8 space-y-6">
                {activeLecture ? (
                  <div className="bg-white rounded-3xl border border-[#C6E870] shadow-md overflow-hidden transition-all">
                    {/* Video Player Container (16:9 Aspect Ratio) */}
                    <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden">
                      {activeYtId ? (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${activeYtId}?rel=0&modestbranding=1&enablejsapi=1`}
                          title={activeLecture.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="w-full h-full border-0"
                        ></iframe>
                      ) : activeLecture.videoUrl.endsWith(".mp4") || activeLecture.videoUrl.includes("commondatastorage") ? (
                        <video
                          controls
                          className="w-full h-full object-contain"
                          src={activeLecture.videoUrl}
                          poster={`https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&auto=format&fit=crop&q=80`}
                        >
                          Your browser does not support HTML5 video.
                        </video>
                      ) : (
                        <div className="p-8 text-center text-white space-y-4">
                          <Play className="w-16 h-16 text-[#FFC31F] mx-auto opacity-80" />
                          <p className="text-sm font-semibold">{activeLecture.title}</p>
                          <a
                            href={activeLecture.videoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FFC31F] text-[#1A1A1A] rounded-xl text-xs font-bold hover:bg-[#F0B000] transition-all shadow-md"
                          >
                            <ExternalLink className="w-4 h-4" />
                            Open Video in New Tab
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Player Controls Bar */}
                    <div className="p-6 border-b border-[#C6E870]/60 bg-[#EAF9C8]/40 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handlePrevLecture}
                          disabled={activeIndex <= 0}
                          className="px-3.5 py-2 bg-white border border-[#C6E870] text-[#2F4A10] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold rounded-xl hover:bg-[#EAF9C8] transition-all shadow-sm"
                        >
                          ◀ Previous
                        </button>
                        <button
                          onClick={handleNextLecture}
                          disabled={activeIndex >= filteredLectures.length - 1}
                          className="px-3.5 py-2 bg-white border border-[#C6E870] text-[#2F4A10] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold rounded-xl hover:bg-[#EAF9C8] transition-all shadow-sm"
                        >
                          Next ▶
                        </button>
                      </div>

                      {!isTeacherOrAdmin && (
                        <button
                          onClick={handleToggleProgress}
                          disabled={isTogglingProgress}
                          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-[0.98] ${
                            activeLecture.isCompleted
                              ? "bg-[#EAF9C8] text-[#2F4A10] border border-[#C6E870] hover:bg-[#C6E870]"
                              : "bg-[#FFC31F] text-[#1A1A1A] hover:bg-[#F0B000]"
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {activeLecture.isCompleted ? "Completed ✓" : "Mark as Completed"}
                        </button>
                      )}

                      {isTeacherOrAdmin && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => handleOpenEditModal(activeLecture, e)}
                            className="p-2 text-slate-600 hover:text-[#4A6B1A] bg-white border border-[#C6E870] rounded-xl hover:bg-[#EAF9C8] transition-all"
                            title="Edit Video Lecture"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleDeleteLecture(activeLecture._id, e)}
                            className="p-2 text-slate-600 hover:text-red-600 bg-white border border-[#C6E870] rounded-xl hover:bg-red-50 transition-all"
                            title="Delete Video Lecture"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Lecture Details & Description */}
                    <div className="p-6 sm:p-8 space-y-6">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span className="px-2.5 py-1 bg-[#EAF9C8] text-[#2F4A10] font-bold text-xs rounded-lg border border-[#C6E870]">
                            {activeLecture.moduleName || "General Topic"}
                          </span>
                          {activeLecture.durationMinutes ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                              <Clock className="w-3.5 h-3.5" />
                              {activeLecture.durationMinutes} minutes
                            </span>
                          ) : null}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                          {activeLecture.title}
                        </h2>
                        {activeLecture.description && (
                          <p className="text-slate-600 text-sm mt-3 leading-relaxed">
                            {activeLecture.description}
                          </p>
                        )}
                      </div>

                      {/* Lecture Notes Section */}
                      {activeLecture.notes && (
                        <div className="p-5 bg-white rounded-2xl border border-[#FFC31F]">
                          <h4 className="text-xs font-bold text-[#2F4A10] uppercase tracking-wider flex items-center gap-1.5 mb-2">
                            <BookOpen className="w-4 h-4 text-[#4A6B1A]" />
                            Key Lecture Notes & Takeaways
                          </h4>
                          <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                            {activeLecture.notes}
                          </div>
                        </div>
                      )}

                      {/* Supplementary Resources */}
                      {activeLecture.resources && activeLecture.resources.length > 0 && (
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#4A6B1A]" />
                            Lecture Materials & Downloads
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {activeLecture.resources.map((res, idx) => (
                              <a
                                key={idx}
                                href={res.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between p-3.5 bg-white hover:bg-[#EAF9C8] border border-[#C6E870] hover:border-[#4A6B1A] rounded-xl transition-all group"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <FileText className="w-4 h-4 text-slate-500 group-hover:text-[#4A6B1A] shrink-0" />
                                  <span className="text-sm font-semibold text-slate-800 group-hover:text-[#4A6B1A] truncate">
                                    {res.title}
                                  </span>
                                </div>
                                <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-[#4A6B1A] shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right Column: Lecture Playlist & Module List (4 cols) */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-white rounded-3xl border border-[#C6E870] shadow-sm p-6 space-y-4 sticky top-6">
                  {/* Playlist Header */}
                  <div className="flex items-center justify-between border-b border-[#C6E870]/60 pb-4">
                    <div>
                      <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                        <Layers className="w-5 h-5 text-[#4A6B1A]" />
                        Course Playlist
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {filteredLectures.length} of {lectures.length} lectures
                      </p>
                    </div>
                  </div>

                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search lectures or topics..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-white border border-[#C6E870] rounded-xl text-xs focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none transition-all"
                    />
                  </div>

                  {/* Module Pill Filter */}
                  {modulesList.length > 2 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                      {modulesList.map((mod) => (
                        <button
                          key={mod}
                          onClick={() => setSelectedModule(mod)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                            selectedModule === mod
                              ? "bg-[#4A6B1A] text-white shadow-sm"
                              : "bg-white border border-[#C6E870] text-[#2F4A10] hover:bg-[#EAF9C8]"
                          }`}
                        >
                          {mod}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Lecture Playlist Items */}
                  <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
                    {filteredLectures.length === 0 ? (
                      <div className="p-6 text-center bg-[#EAF9C8]/40 rounded-2xl border border-dashed border-[#C6E870] text-slate-600 text-xs font-medium">
                        No lectures match your search or filter.
                      </div>
                    ) : (
                      filteredLectures.map((lec, idx) => {
                        const isActive = activeLecture?._id === lec._id;
                        const ytId = lec.youtubeVideoId || extractYouTubeId(lec.videoUrl);
                        const thumbnail = ytId
                          ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
                          : "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=300&auto=format&fit=crop&q=60";

                        return (
                          <div
                            key={lec._id}
                            onClick={() => setActiveLecture(lec)}
                            className={`group relative p-3 rounded-2xl border transition-all cursor-pointer flex gap-3 items-center ${
                              isActive
                                ? "bg-[#EAF9C8]/60 border-[#4A6B1A] ring-2 ring-[#4A6B1A]/20 shadow-sm"
                                : "bg-white hover:bg-[#EAF9C8]/30 border-[#C6E870]"
                            }`}
                          >
                            {/* Thumbnail */}
                            <div className="relative w-20 h-14 rounded-xl overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center">
                              <img
                                src={thumbnail}
                                alt={lec.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                <Play className={`w-5 h-5 ${isActive ? "text-[#FFC31F]" : "text-white"}`} />
                              </div>
                              {lec.durationMinutes ? (
                                <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[9px] font-bold px-1 rounded">
                                  {lec.durationMinutes}m
                                </span>
                              ) : null}
                            </div>

                            {/* Title & Metadata */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1 text-[10px] font-bold text-[#4A6B1A] uppercase tracking-tight">
                                <span>#{idx + 1}</span>
                                <span>•</span>
                                <span className="truncate">{lec.moduleName || "General"}</span>
                              </div>
                              <h4
                                className={`text-xs font-bold mt-0.5 line-clamp-1 transition-colors ${
                                  isActive ? "text-[#2F4A10] font-bold" : "text-slate-800 group-hover:text-[#4A6B1A]"
                                }`}
                              >
                                {lec.title}
                              </h4>

                              {/* Completion indicator */}
                              <div className="mt-1.5 flex items-center gap-1.5">
                                {lec.isCompleted ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2F4A10] bg-[#EAF9C8] px-1.5 py-0.5 rounded-md">
                                    <Check className="w-3 h-3" /> Watched
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium text-slate-600">
                                    Not watched
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Teacher/Admin Edit & Delete (same actions as before) */}
                            {isTeacherOrAdmin && (
                              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                  onClick={(e) => handleOpenEditModal(lec, e)}
                                  className="p-1 text-slate-500 hover:text-[#4A6B1A] rounded"
                                  title="Edit"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => handleDeleteLecture(lec._id, e)}
                                  className="p-1 text-slate-500 hover:text-red-600 rounded"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create / Edit Video Lecture Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="bg-white rounded-3xl max-w-2xl w-full shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200 border border-[#C6E870]">
              
              {/* Modal Header */}
              <div className="bg-[#4A6B1A] px-6 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-2.5">
                  <Video className="w-5 h-5 text-[#EAF9C8]" />
                  <h3 className="font-bold text-lg">
                    {editingLecture ? "Edit Video Lecture" : "Add New Video Lecture"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-white/80 hover:text-white transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Form Content */}
              <form onSubmit={handleSaveLecture} className="p-6 space-y-5 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Lecture Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Introduction to Integrated Pest Management"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                      Module / Section Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Module 1: Crop Ecology"
                      value={formData.moduleName}
                      onChange={(e) => setFormData({ ...formData, moduleName: e.target.value })}
                      className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                      Duration (Minutes)
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="20"
                      value={formData.durationMinutes}
                      onChange={(e) => setFormData({ ...formData, durationMinutes: parseInt(e.target.value) || 0 })}
                      className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    YouTube URL or Video Link *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. https://www.youtube.com/watch?v=dQw4w9WgXcQ (Listed / Unlisted links supported)"
                    value={formData.videoUrl}
                    onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                  />
                  {formData.videoUrl && extractYouTubeId(formData.videoUrl) && (
                    <div className="mt-2.5 p-3 bg-[#EAF9C8] rounded-xl border border-[#C6E870] flex items-center gap-3">
                      <img
                        src={`https://img.youtube.com/vi/${extractYouTubeId(formData.videoUrl)}/default.jpg`}
                        alt="Preview"
                        className="w-14 h-10 object-cover rounded-lg"
                      />
                      <div className="text-xs text-[#2F4A10]">
                        <span className="font-bold">✓ YouTube Video Detected!</span>
                        <p className="text-[11px] text-[#3A5614] font-mono mt-0.5">ID: {extractYouTubeId(formData.videoUrl)}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Lecture Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Brief description of what is covered in this video lecture..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Study Notes / Key Summary
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add bullet points or key takeaways for students to study alongside the video..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-[#C6E870] rounded-xl text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none"
                  ></textarea>
                </div>

                {/* Resource Links */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Supplementary Resources / Handouts (Optional)
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Resource Title (e.g. Lecture Slides PDF)"
                      value={newResource.title}
                      onChange={(e) => setNewResource({ ...newResource, title: e.target.value })}
                      className="flex-1 px-3 py-2 bg-white border border-[#C6E870] rounded-xl text-xs outline-none focus:border-[#4A6B1A]"
                    />
                    <input
                      type="text"
                      placeholder="URL (https://...)"
                      value={newResource.url}
                      onChange={(e) => setNewResource({ ...newResource, url: e.target.value })}
                      className="flex-1 px-3 py-2 bg-white border border-[#C6E870] rounded-xl text-xs outline-none focus:border-[#4A6B1A]"
                    />
                    <button
                      type="button"
                      onClick={handleAddResource}
                      className="px-3 py-2 bg-[#4A6B1A] text-white rounded-xl text-xs font-bold hover:bg-[#2F4A10]"
                    >
                      Add
                    </button>
                  </div>

                  {formData.resources.length > 0 && (
                    <div className="space-y-1.5 mt-2">
                      {formData.resources.map((res, i) => (
                        <div key={i} className="flex items-center justify-between p-2 bg-[#EAF9C8] rounded-lg text-xs">
                          <span className="font-semibold text-slate-800">{res.title}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveResource(i)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Modal Footer */}
                <div className="pt-4 border-t border-[#C6E870]/60 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-5 py-2.5 border border-[#C6E870] rounded-xl text-sm font-semibold text-[#2F4A10] hover:bg-[#EAF9C8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2.5 bg-[#FFC31F] hover:bg-[#F0B000] text-[#1A1A1A] rounded-xl text-sm font-bold shadow-md hover:shadow-lg disabled:opacity-50 transition-all active:scale-[0.98]"
                  >
                    {isSaving ? "Saving..." : editingLecture ? "Update Lecture" : "Save & Publish"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}