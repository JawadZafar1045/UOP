"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useStore } from "@/store/useStore";
import {
  GraduationCap, BarChart3, TrendingUp, Users, BookOpen,
  ArrowLeft, ChevronDown, ChevronRight, Award, AlertCircle,
  CheckCircle, XCircle, Layers, Calculator, Star
} from "lucide-react";
import Loader from "@/components/ui/Loader";
import * as lmsService from "@/services/lms.service";

// ── Types ─────────────────────────────────────────────────────────────────────
interface CoursePerf {
  _id: string;
  title: string;
  courseCode?: string;
  creditHours: number;
  isCommon: boolean;
  majorId?: string;
  score: number;
  quizAvg: number | null;
  assignAvg: number | null;
  attendPct: number | null;
  dataAvailable: boolean;
}

interface MajorBreakdown {
  majorId: string;
  majorName: string;
  majorCode?: string;
  performance: number;
  courses: CoursePerf[];
}

interface StudentRow {
  studentId: string;
  name: string;
  email: string;
  rollNumber?: string;
  degreePerformance: number;
  majorPerformance: number | null;
  commonSubjectsPerformance: number | null;
  isPassing: boolean;
}

interface OverviewData {
  program: { _id: string; name: string; school?: string };
  majors: any[];
  totalStudents: number;
  classAvgPerformance: number;
  students: StudentRow[];
  courses: any[];
}

interface StudentPerfData {
  student: { _id: string; name: string; email: string; rollNumber?: string };
  program: { _id: string; name: string; school?: string; passingGradePercent?: number };
  degreePerformance: number;
  majorPerformance: number | null;
  commonSubjectsPerformance: number | null;
  majorBreakdown: MajorBreakdown[];
  commonCourses: CoursePerf[];
  courses: CoursePerf[];
  isPassing: boolean;
  message?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const scoreColor = (score: number) => {
  if (score >= 80) return "text-[#2F4A10] bg-[#EAF9C8] border-[#C6E870]";
  if (score >= 60) return "text-[#2F4A10] bg-white border-[#4A6B1A]";
  if (score >= 40) return "text-[#1A1A1A] bg-[#FFC31F] border-[#FFC31F]";
  return "text-red-700 bg-red-50 border-red-200";
};

const ScoreBadge = ({ score, size = "sm" }: { score: number; size?: "sm" | "lg" }) => (
  <span className={`inline-flex items-center font-bold rounded-full border px-2.5 ${size === "lg" ? "py-1 text-base" : "py-0.5 text-xs"} ${scoreColor(score)}`}>
    {score.toFixed(1)}%
  </span>
);

// color is now a plain colour value (hex), applied as an inline style
const MiniBar = ({ value, max = 100, color = "#4A6B1A" }: { value: number; max?: number; color?: string }) => (
  <div className="h-1.5 bg-[#EAF9C8] rounded-full overflow-hidden w-full">
    <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (value / max) * 100)}%`, backgroundColor: color }} />
  </div>
);

// ══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ══════════════════════════════════════════════════════════════════════════════
export default function ProgramPerformancePage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useStore();
  const programId = params?.id as string;

  const isStudent = user?.role === "student";

  const [overviewData, setOverviewData] = useState<OverviewData | null>(null);
  const [studentData, setStudentData] = useState<StudentPerfData | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);
  const [drillData, setDrillData] = useState<StudentPerfData | null>(null);
  const [loading, setLoading] = useState(true);
  const [drillLoading, setDrillLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedMajors, setExpandedMajors] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!programId || !user) return;
    const fetch = async () => {
      setLoading(true);
      try {
        if (isStudent) {
          const data = await lmsService.getStudentDegreePerformance(programId);
          setStudentData(data);
        } else {
          const data = await lmsService.getProgramPerformanceOverview(programId);
          setOverviewData(data);
        }
      } catch (e: any) {
        setError(e?.response?.data?.message || e?.message || "Failed to load performance data.");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [programId, user]);

  const handleDrillStudent = async (student: StudentRow) => {
    setSelectedStudent(student);
    setDrillLoading(true);
    try {
      const data = await lmsService.getStudentDegreePerformance(programId, student.studentId);
      setDrillData(data);
      setExpandedMajors(new Set((data.majorBreakdown || []).map((m: MajorBreakdown) => m.majorId)));
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || "Failed to load student performance.");
    } finally {
      setDrillLoading(false);
    }
  };

  const toggleMajor = (id: string) => setExpandedMajors(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  // Which data to show for the performance detail panel
  const displayData: StudentPerfData | null = isStudent ? studentData : drillData;

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
      {/* ── Header ── */}
      <div className="flex items-center gap-4">
        <Link href="/lms/programs"
          className="p-2 text-slate-500 hover:text-[#2F4A10] hover:bg-[#EAF9C8] rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <div className="w-9 h-9 bg-[#4A6B1A] rounded-xl flex items-center justify-center shadow-sm">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            {isStudent ? "My Degree Performance" : "Program Performance Overview"}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {isStudent
              ? "Your academic performance breakdown across all courses"
              : "Multi-level weighted performance across all enrolled students"
            }
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />{error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20"><Loader size="md" text="Computing weighted performance..." /></div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

          {/* ═══ LEFT: OVERVIEW / STUDENT LIST ═══ */}
          <div className="xl:col-span-1 space-y-5">
            {/* KPI Cards */}
            {isStudent && studentData ? (
              <StudentKPICards data={studentData} />
            ) : overviewData ? (
              <AdminKPICards data={overviewData} />
            ) : null}

            {/* Student list (admin/teacher only) */}
            {!isStudent && overviewData && (
              <div className="bg-white border border-[#C6E870] rounded-2xl shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-[#C6E870]/60 flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#4A6B1A]" />
                    Students
                  </h3>
                  <span className="text-xs text-slate-600">{overviewData.students.length} enrolled</span>
                </div>
                <div className="divide-y divide-[#C6E870]/40 max-h-[480px] overflow-y-auto">
                  {overviewData.students.length === 0 ? (
                    <p className="text-sm text-slate-600 text-center py-8">No students enrolled.</p>
                  ) : (
                    overviewData.students.map(s => (
                      <button key={s.studentId}
                        onClick={() => handleDrillStudent(s)}
                        className={`w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-[#EAF9C8]/30 transition-colors ${selectedStudent?.studentId === s.studentId ? "bg-[#EAF9C8]/60 border-l-2 border-[#4A6B1A]" : ""}`}>
                        <div className="w-8 h-8 rounded-full bg-[#EAF9C8] border border-[#C6E870] flex items-center justify-center text-[#2F4A10] font-bold text-xs shrink-0">
                          {s.name?.[0]?.toUpperCase() || "S"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800 truncate">{s.name}</p>
                          {s.rollNumber && <p className="text-xs text-slate-600 font-mono">{s.rollNumber}</p>}
                          <MiniBar value={s.degreePerformance} color={s.degreePerformance >= 60 ? "#4A6B1A" : "#DC2626"} />
                        </div>
                        <div className="shrink-0">
                          <ScoreBadge score={s.degreePerformance} />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ═══ RIGHT: PERFORMANCE DETAIL PANEL ═══ */}
          <div className="xl:col-span-2 space-y-5">
            {drillLoading && (
              <div className="flex justify-center py-10"><Loader size="md" text="Loading student details..." /></div>
            )}
            {!drillLoading && displayData && (
              <PerformanceDetailPanel
                data={displayData}
                expandedMajors={expandedMajors}
                toggleMajor={toggleMajor}
                isStudent={isStudent}
              />
            )}
            {!drillLoading && !displayData && !isStudent && (
              <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-[#C6E870] rounded-2xl text-center">
                <Users className="w-10 h-10 text-[#C6E870] mb-3" />
                <p className="text-slate-700 font-medium">Select a student</p>
                <p className="text-slate-600 text-sm mt-1">Click a student to view their detailed degree performance</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Student KPI Cards ─────────────────────────────────────────────────────────
function StudentKPICards({ data }: { data: StudentPerfData }) {
  return (
    <div className="space-y-3">
      {/* Degree Performance */}
      <div className="bg-[#4A6B1A] rounded-2xl p-5 text-white shadow-md">
        <div className="flex items-center gap-2 mb-3">
          <GraduationCap className="w-5 h-5 opacity-80" />
          <span className="text-sm font-semibold opacity-80">{data.program.name}</span>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-4xl font-black">{data.degreePerformance.toFixed(1)}%</p>
            <p className="text-sm opacity-80 mt-1">Overall Degree Performance</p>
          </div>
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold ${data.isPassing ? "bg-white text-[#2F4A10]" : "bg-red-600 text-white"}`}>
            {data.isPassing ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {data.isPassing ? "Passing" : "Failing"}
          </div>
        </div>
        <div className="mt-4 bg-[#3A5614] rounded-full h-2">
          <div className="h-full bg-[#FFC31F] rounded-full" style={{ width: `${Math.min(100, data.degreePerformance)}%` }} />
        </div>
        {data.program.passingGradePercent && (
          <p className="text-xs opacity-80 mt-1">Passing threshold: {data.program.passingGradePercent}%</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {data.majorPerformance !== null && (
          <div className="bg-white border border-[#C6E870] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Layers className="w-4 h-4 text-[#4A6B1A]" />
              <span className="text-xs font-bold text-[#2F4A10] uppercase tracking-wide">Major</span>
            </div>
            <p className="text-2xl font-black text-[#2F4A10]">{data.majorPerformance.toFixed(1)}%</p>
          </div>
        )}
        {data.commonSubjectsPerformance !== null && (
          <div className="bg-[#EAF9C8] border border-[#C6E870] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <BookOpen className="w-4 h-4 text-[#4A6B1A]" />
              <span className="text-xs font-bold text-[#2F4A10] uppercase tracking-wide">Common</span>
            </div>
            <p className="text-2xl font-black text-[#2F4A10]">{data.commonSubjectsPerformance.toFixed(1)}%</p>
          </div>
        )}
      </div>

      {/* Weighted Formula Explainer */}
      <div className="bg-white border border-[#FFC31F] rounded-xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <Calculator className="w-4 h-4 text-[#4A6B1A]" />
          <span className="text-xs font-bold text-[#2F4A10] uppercase tracking-wide">Weighted Calculation</span>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">
          Each course score = 40% Quizzes + 40% Assignments + 20% Attendance<br />
          Degree Performance = Σ(Course Score × Credit Hours) ÷ Σ(Credit Hours)
        </p>
      </div>
    </div>
  );
}

// ── Admin KPI Cards ───────────────────────────────────────────────────────────
function AdminKPICards({ data }: { data: OverviewData }) {
  const passing = data.students.filter(s => s.isPassing).length;
  const failing = data.students.filter(s => !s.isPassing).length;

  return (
    <div className="space-y-3">
      <div className="bg-[#EAF9C8] border border-[#C6E870] rounded-2xl p-5 text-[#2F4A10] shadow-sm">
        <p className="text-sm font-semibold opacity-80 mb-1">{data.program.name}</p>
        {data.program.school && <p className="text-xs opacity-70 mb-3">{data.program.school}</p>}
        <p className="text-4xl font-black">{data.classAvgPerformance.toFixed(1)}%</p>
        <p className="text-sm opacity-80 mt-1">Class Average Performance</p>
        <div className="mt-4 bg-white rounded-full h-2">
          <div className="h-full bg-[#4A6B1A] rounded-full" style={{ width: `${Math.min(100, data.classAvgPerformance)}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Students", value: data.totalStudents, icon: <Users className="w-4 h-4" />, box: "bg-white border-[#C6E870]", iconCls: "text-[#4A6B1A]", valCls: "text-[#2F4A10]", labelCls: "text-[#3A5614]" },
          { label: "Passing", value: passing, icon: <CheckCircle className="w-4 h-4" />, box: "bg-[#EAF9C8] border-[#C6E870]", iconCls: "text-[#4A6B1A]", valCls: "text-[#2F4A10]", labelCls: "text-[#3A5614]" },
          { label: "Failing", value: failing, icon: <XCircle className="w-4 h-4" />, box: "bg-red-50 border-red-100", iconCls: "text-red-600", valCls: "text-red-800", labelCls: "text-red-600" },
        ].map(s => (
          <div key={s.label} className={`${s.box} border rounded-xl p-3 text-center`}>
            <div className={`flex justify-center ${s.iconCls} mb-1`}>{s.icon}</div>
            <p className={`text-xl font-black ${s.valCls}`}>{s.value}</p>
            <p className={`text-[10px] font-bold ${s.labelCls} uppercase`}>{s.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Performance Detail Panel ──────────────────────────────────────────────────
function PerformanceDetailPanel({
  data,
  expandedMajors,
  toggleMajor,
  isStudent,
}: {
  data: StudentPerfData;
  expandedMajors: Set<string>;
  toggleMajor: (id: string) => void;
  isStudent: boolean;
}) {
  return (
    <>
      {/* Student header (admin view) */}
      {!isStudent && (
        <div className="bg-white border border-[#C6E870] rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF9C8] border border-[#C6E870] flex items-center justify-center text-[#2F4A10] font-black text-xl shrink-0">
            {data.student.name?.[0]?.toUpperCase() || "S"}
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-slate-900 text-lg">{data.student.name}</h3>
            <p className="text-sm text-slate-600">{data.student.email}</p>
            {data.student.rollNumber && <p className="text-xs font-mono text-slate-600">{data.student.rollNumber}</p>}
          </div>
          <div className="text-right">
            <ScoreBadge score={data.degreePerformance} size="lg" />
            <p className="text-xs text-slate-600 mt-1">Degree Performance</p>
            <span className={`text-xs font-bold ${data.isPassing ? "text-[#4A6B1A]" : "text-red-600"}`}>
              {data.isPassing ? "✓ Passing" : "✗ Failing"}
            </span>
          </div>
        </div>
      )}

      {/* Message if no data */}
      {data.message && (
        <div className="bg-white border border-[#FFC31F] rounded-xl p-4 text-sm text-[#2F4A10]">{data.message}</div>
      )}

      {/* Common Subjects */}
      {data.commonCourses && data.commonCourses.length > 0 && (
        <div className="bg-white border border-[#C6E870] rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#C6E870]/60 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4A6B1A]" />
            <h3 className="font-bold text-slate-800">Common Subjects</h3>
            {data.commonSubjectsPerformance !== null && (
              <ScoreBadge score={data.commonSubjectsPerformance} />
            )}
          </div>
          <CourseTable courses={data.commonCourses} />
        </div>
      )}

      {/* Majors */}
      {data.majorBreakdown && data.majorBreakdown.length > 0 && data.majorBreakdown.map(major => (
        <div key={String(major.majorId)} className="bg-white border border-[#C6E870] rounded-2xl shadow-sm overflow-hidden">
          <button onClick={() => toggleMajor(String(major.majorId))}
            className="w-full flex items-center gap-3 px-5 py-4 border-b border-[#C6E870]/60 hover:bg-[#EAF9C8]/30 transition-colors">
            <div className="w-8 h-8 bg-[#EAF9C8] rounded-lg flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[#4A6B1A]" />
            </div>
            <div className="flex-1 text-left">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800">{major.majorName}</span>
                {major.majorCode && (
                  <span className="text-xs font-mono font-bold bg-[#EAF9C8] text-[#2F4A10] px-1.5 py-0.5 rounded border border-[#C6E870]">{major.majorCode}</span>
                )}
              </div>
              <p className="text-xs text-slate-600">{major.courses.length} subjects</p>
            </div>
            <ScoreBadge score={major.performance} />
            {expandedMajors.has(String(major.majorId))
              ? <ChevronDown className="w-4 h-4 text-slate-500" />
              : <ChevronRight className="w-4 h-4 text-slate-500" />
            }
          </button>
          {expandedMajors.has(String(major.majorId)) && (
            <CourseTable courses={major.courses} />
          )}
        </div>
      ))}

      {/* All courses fallback if no breakdown */}
      {(!data.majorBreakdown || data.majorBreakdown.length === 0) && data.courses && data.courses.length > 0 && (
        <div className="bg-white border border-[#C6E870] rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#C6E870]/60">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#4A6B1A]" />All Courses
            </h3>
          </div>
          <CourseTable courses={data.courses} />
        </div>
      )}
    </>
  );
}

// ── Course Table ──────────────────────────────────────────────────────────────
function CourseTable({ courses }: { courses: CoursePerf[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-[#EAF9C8]/60 border-b border-[#C6E870]/60">
          <tr>
            {["Subject", "Code", "Credits", "Quizzes", "Assignments", "Attendance", "Score"].map(h => (
              <th key={h} className="text-left px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#C6E870]/40">
          {courses.map(c => (
            <tr key={c._id} className="hover:bg-[#EAF9C8]/30 transition-colors">
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-800 text-sm">{c.title}</div>
                {!c.dataAvailable && (
                  <span className="text-[10px] text-slate-600 font-medium">No assessment data</span>
                )}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.courseCode || "—"}</td>
              <td className="px-4 py-3 text-center">
                <span className="font-bold text-slate-700 bg-[#EAF9C8] px-2 py-0.5 rounded-md text-xs">{c.creditHours} Cr</span>
              </td>
              <td className="px-4 py-3">
                {c.quizAvg !== null ? (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold">{c.quizAvg.toFixed(1)}%</span>
                    <MiniBar value={c.quizAvg} color="#4A6B1A" />
                  </div>
                ) : <span className="text-slate-500 text-xs">—</span>}
              </td>
              <td className="px-4 py-3">
                {c.assignAvg !== null ? (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold">{c.assignAvg.toFixed(1)}%</span>
                    <MiniBar value={c.assignAvg} color="#FFC31F" />
                  </div>
                ) : <span className="text-slate-500 text-xs">—</span>}
              </td>
              <td className="px-4 py-3">
                {c.attendPct !== null ? (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold">{c.attendPct.toFixed(1)}%</span>
                    <MiniBar value={c.attendPct} color="#C6E870" />
                  </div>
                ) : <span className="text-slate-500 text-xs">—</span>}
              </td>
              <td className="px-4 py-3">
                <ScoreBadge score={c.score} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}