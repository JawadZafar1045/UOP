"use client";

import { useEffect, useState, use } from 'react';
import { useLmsStore } from '@/store/lmsStore';
import { useStore } from '@/store/useStore';
import { Calendar, Plus, CheckCircle2, XCircle, Users, Eye, ChevronLeft, Edit2, Trash2 } from 'lucide-react';
import Loader from '@/components/ui/Loader';
import Link from 'next/link';
import * as lmsService from '@/services/lms.service';

export default function SessionsPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const courseId = resolvedParams.id;
  const { sessions, isLoading, error, fetchSessions, createSession, toggleSession, markPresent } = useLmsStore();
  const { user } = useStore();
  
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ title: '', date: '', attendanceCloseAt: '' });
  const [materialFiles, setMaterialFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMarking, setIsMarking] = useState<string | null>(null);
  const [isToggling, setIsToggling] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editSessionId, setEditSessionId] = useState<string | null>(null);
  const { updateSession } = useLmsStore();
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [currentAttendanceList, setCurrentAttendanceList] = useState<any[]>([]);
  const [activeSessionName, setActiveSessionName] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  useEffect(() => {
    fetchSessions(courseId);
  }, [courseId, fetchSessions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (isEditing && editSessionId) {
        // For editing, we use a simple object as we don't handle file updates yet in this modal for simplicity
        // or we could refactor to use FormData.
        await updateSession(editSessionId, {
          title: formData.title,
          date: formData.date,
          attendanceCloseAt: formData.attendanceCloseAt || null
        });
      } else {
        const submitData = new FormData();
        submitData.append('title', formData.title);
        submitData.append('date', formData.date);
        if (formData.attendanceCloseAt) {
          submitData.append('attendanceCloseAt', formData.attendanceCloseAt);
        }
        if (materialFiles && materialFiles.length > 0) {
          materialFiles.forEach(file => {
            submitData.append('materials', file);
          });
        }

        await createSession(courseId, submitData);
      }
      setShowModal(false);
      setFormData({ title: '', date: '', attendanceCloseAt: '' });
      setMaterialFiles([]);
      setIsEditing(false);
      setEditSessionId(null);
    } catch (err) {
      console.error(err);
      alert('Failed to save session');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (session: any) => {
    setIsEditing(true);
    setEditSessionId(session._id);
    setFormData({
      title: session.title,
      date: new Date(session.date).toISOString().split('T')[0],
      attendanceCloseAt: session.attendanceCloseAt ? new Date(session.attendanceCloseAt).toISOString().slice(0, 16) : ''
    });
    setShowModal(true);
  };

  const openCreateModal = () => {
    setIsEditing(false);
    setEditSessionId(null);
    setFormData({ title: '', date: '', attendanceCloseAt: '' });
    setMaterialFiles([]);
    setShowModal(true);
  };

  const handleToggle = async (sessionId: string) => {
    setIsToggling(sessionId);
    try {
      await toggleSession(sessionId);
    } finally {
      setIsToggling(null);
    }
  };

  const handleMarkPresent = async (sessionId: string) => {
    setIsMarking(sessionId);
    try {
      await markPresent(sessionId);
      alert('Successfully marked present!');
      // Refresh to update summary and session list
      if (!isTeacherOrAdmin) {
        fetchSessions(courseId);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to mark attendance.');
    } finally {
      setIsMarking(null);
    }
  };
  
  const handleViewAttendance = async (sessionId: string, sessionTitle: string) => {
    try {
      const list = await lmsService.getSessionAttendance(sessionId);
      setCurrentAttendanceList(list);
      setActiveSessionName(sessionTitle);
      setShowAttendanceModal(true);
    } catch (err) {
      alert('Failed to load attendance list');
    }
  };

  const handleDeleteClick = (sessionId: string) => {
    setSessionToDelete(sessionId);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      const { deleteSession } = useLmsStore.getState();
      await deleteSession(sessionToDelete);
      setShowDeleteConfirm(false);
      setSessionToDelete(null);
      alert('Session deleted successfully!');
    } catch (err: any) {
      alert(err.message || 'Failed to delete session');
    } finally {
      setIsDeleting(false);
    }
  };

  const isAttendanceActive = (session: any) => {
    if (!session.isOpen) return false;
    // If no attendanceCloseAt is set, attendance is active as long as isOpen is true
    if (!session.attendanceCloseAt) return true;
    // Check if current time is before attendanceCloseAt
    return new Date() < new Date(session.attendanceCloseAt);
  };

  const getViewUrl = (url: string) => {
    if (!url) return '';
    // Strip fl_attachment so files view/stream inline in the browser instead of triggering a download
    return url.replace(/\/fl_attachment(:\w+)?\//, '/').replace(/\/fl_attachment\//, '/').replace('/upload/fl_attachment/', '/upload/');
  };

  if (isLoading && sessions.length === 0) {
    return <div className="p-8 flex justify-center"><Loader size="md" text="Loading sessions..." /></div>;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <Link href={`/lms/courses/${courseId}`} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#C6E870] text-[#2F4A10] text-sm font-bold rounded-xl shadow-sm hover:bg-[#EAF9C8] transition-all group active:scale-[0.98]">
            <ChevronLeft className="w-4 h-4 transform group-hover:-translate-x-0.5 transition-transform" />
            Back to Course
          </Link>
          
          {isTeacherOrAdmin && (
            <button 
              onClick={openCreateModal} 
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FFC31F] text-[#1A1A1A] text-sm font-bold rounded-xl shadow-md hover:bg-[#F0B000] transition-all active:scale-[0.98]"
            >
              <Plus className="w-4.5 h-4.5" />
              Create Session
            </button>
          )}
        </div>

        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Course Study Material & Sessions</h1>
          <p className="text-slate-600 mt-1.5 text-[15px]">Access course study materials, lecture files, and track attendance.</p>
        </div>
      </div>

      {error && <div className="p-4 bg-red-50 text-red-600 rounded-lg border border-red-100">{error}</div>}


      {sessions.length === 0 ? (
        <div className="bg-white border border-[#C6E870] rounded-xl p-12 text-center">
          <Calendar className="w-12 h-12 text-[#C6E870] mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900">No sessions yet</h3>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#C6E870] overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#EAF9C8]/60 text-slate-600 border-b border-[#C6E870]">
              <tr>
                <th className="px-6 py-4 font-medium">Session Title</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium">Material</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C6E870]/40">
              {sessions.map((session) => (
                <tr key={session._id} className="hover:bg-[#EAF9C8]/30 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900">{session.title}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {new Date(session.date).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    {session.materials && session.materials.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {session.materials.map((m: any, idx: number) => (
                          <a
                            key={idx}
                            href={getViewUrl(m.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-sm text-[#4A6B1A] hover:text-[#2F4A10] hover:underline"
                            title={`View ${m.name}`}
                          >
                            <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate max-w-[150px]" title={m.name}>{m.name}</span>
                          </a>
                        ))}
                      </div>
                    ) : session.materialUrl ? (
                      <a
                        href={getViewUrl(session.materialUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-sm text-[#4A6B1A] hover:text-[#2F4A10] hover:underline"
                        title="View Material"
                      >
                        <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>View Material</span>
                      </a>
                    ) : (
                      <span className="text-sm text-slate-600">None</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${isAttendanceActive(session) ? 'bg-[#EAF9C8] text-[#2F4A10] border border-[#C6E870]' : 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
                      {isAttendanceActive(session) ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {isAttendanceActive(session) ? 'Open' : 'Closed'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {isTeacherOrAdmin ? (
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openEditModal(session)} className="p-1.5 text-slate-500 hover:text-[#4A6B1A] hover:bg-[#EAF9C8] rounded-lg transition-all" title="Edit Session">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDeleteClick(session._id)} disabled={isDeleting} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50" title="Delete Session">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleToggle(session._id)}
                            disabled={isToggling === session._id}
                            className="flex items-center gap-1 text-[#4A6B1A] hover:text-[#2F4A10] font-medium text-xs disabled:opacity-50"
                          >
                            {isToggling === session._id
                              ? <><Loader size="sm" /> Updating...</>
                              : session.isOpen ? 'Close Attendance' : 'Open Attendance'}
                          </button>
                        </div>
                        <button onClick={() => handleViewAttendance(session._id, session.title)} className="text-[#4A6B1A] hover:text-[#2F4A10] font-medium text-[11px] flex items-center gap-1">
                          <Users className="w-3 h-3" /> View List
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => handleMarkPresent(session._id)}
                        disabled={!isAttendanceActive(session) || session.isAttended || isMarking === session._id}
                        className={`px-3 py-1.5 rounded-md font-medium border transition-all ${
                          session.isAttended
                            ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                            : isAttendanceActive(session)
                              ? 'bg-[#FFC31F] text-[#1A1A1A] border-transparent hover:bg-[#F0B000]' 
                              : 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        {isMarking === session._id
                          ? <span className="flex items-center gap-1"><Loader size="sm" /> Marking...</span>
                          : session.isAttended
                            ? 'Present'
                            : isAttendanceActive(session)
                              ? 'Mark Present'
                              : 'Closed'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden border border-[#C6E870]">
            <div className="p-6 border-b border-[#C6E870]/60 flex justify-between items-center">
              <h2 className="text-xl font-bold text-slate-900">{isEditing ? 'Edit Session' : 'Create Session'}</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-500 hover:text-slate-700">
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                <input required type="text" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full rounded-lg border border-[#C6E870] px-3 py-2 text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none" placeholder="e.g. Lecture 1: Intro" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                <input required type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full rounded-lg border border-[#C6E870] px-3 py-2 text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Attendance Close At (Optional)</label>
                <input type="datetime-local" value={formData.attendanceCloseAt} onChange={e => setFormData({...formData, attendanceCloseAt: e.target.value})} className="w-full rounded-lg border border-[#C6E870] px-3 py-2 text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Session Materials (Optional)</label>
                <input type="file" multiple onChange={e => setMaterialFiles(Array.from(e.target.files || []))} className="w-full rounded-lg border border-[#C6E870] px-3 py-2 text-sm focus:ring-2 focus:ring-[#4A6B1A]/30 focus:border-[#4A6B1A] outline-none bg-white file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-[#EAF9C8] file:text-[#2F4A10] hover:file:bg-[#C6E870]" />
                <p className="text-xs text-slate-600 mt-1">Upload multiple PDFs, documents, or videos (max 20MB total).</p>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-medium text-[#2F4A10] hover:bg-[#EAF9C8] rounded-lg">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="flex items-center gap-2 px-4 py-2 bg-[#FFC31F] text-sm font-medium text-[#1A1A1A] rounded-lg shadow-sm hover:bg-[#F0B000] disabled:opacity-50">
                  {isSubmitting ? <><Loader size="sm" />{isEditing ? 'Updating...' : 'Creating...'}</> : (isEditing ? 'Update Session' : 'Create Session')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Attendance List Modal */}
      {showAttendanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden flex flex-col max-h-[80vh] border border-[#C6E870]">
            <div className="p-6 border-b border-[#C6E870]/60 flex justify-between items-center bg-[#EAF9C8]/40">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Attendance: {activeSessionName}</h2>
                <p className="text-xs text-slate-600">{currentAttendanceList.length} Students Present</p>
              </div>
              <button onClick={() => setShowAttendanceModal(false)} className="text-slate-500 hover:text-slate-700">
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              {currentAttendanceList.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-sm">No attendance records found for this session.</div>
              ) : (
                <div className="space-y-2">
                  {currentAttendanceList.map((record, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-[#EAF9C8]/40 border border-[#C6E870]">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{record.studentId?.name || 'Unknown Student'}</p>
                        <p className="text-[11px] text-slate-600">{record.studentId?.email || ''}</p>
                      </div>
                      <span className="text-[10px] text-slate-600">{new Date(record.markedAt || record.createdAt).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-[#C6E870]/60 bg-[#EAF9C8]/20 flex justify-end">
              <button onClick={() => setShowAttendanceModal(false)} className="px-4 py-2 bg-[#4A6B1A] text-white text-xs font-bold rounded-lg hover:bg-[#2F4A10] transition-all shadow-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-hidden border border-[#C6E870]">
            <div className="p-6 border-b border-[#C6E870]/60 flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg text-red-600">
                <Trash2 className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Delete Session?</h2>
            </div>
            <div className="p-6">
              <p className="text-slate-600 text-sm">Are you sure you want to delete this session? This action cannot be undone and all attendance records for this session will be removed.</p>
            </div>
            <div className="p-4 border-t border-[#C6E870]/60 bg-[#EAF9C8]/20 flex justify-end gap-3">
              <button 
                onClick={() => setShowDeleteConfirm(false)} 
                disabled={isDeleting}
                className="px-4 py-2 text-sm font-medium text-[#2F4A10] hover:bg-[#EAF9C8] rounded-lg disabled:opacity-50"
              >
                Cancel
              </button>
              <button 
                onClick={confirmDelete} 
                disabled={isDeleting}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-50 shadow-sm"
              >
                {isDeleting ? <><Loader size="sm" /> Deleting...</> : <>
                  <Trash2 className="w-4 h-4" />
                  Delete Session
                </>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}