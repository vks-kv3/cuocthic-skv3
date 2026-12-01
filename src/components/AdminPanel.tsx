import React, { useState, useEffect } from 'react';
import { ExamSession, ContestConfig } from '../types/quiz';
import { generateCandidateAnswerSheetPDF } from '../utils/pdfGenerator';
import {
  Eye,
  Trash2,
  FileSpreadsheet,
  AlertCircle,
  Save,
  Check,
  X,
  Database,
  Download,
  Search,
  CheckCircle2,
  Trophy,
  Medal,
  Clock,
  ShieldCheck,
  LogOut,
  UserCheck,
  TrendingUp,
} from 'lucide-react';
import {
  auth,
  ADMIN_EMAIL,
  isUserAdmin,
  loginAdminWithGoogle,
  logoutAdmin,
  subscribeToSubmissionsForAdmin,
  deleteSubmissionByAdmin,
  clearAllSubmissionsByAdmin,
  clearAllActiveSessionsByAdmin,
} from '../services/firebase';
import { User, onAuthStateChanged } from 'firebase/auth';

interface AdminPanelProps {
  config: ContestConfig;
  onSaveConfig: (config: ContestConfig) => void;
  onClose: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  config,
  onSaveConfig,
  onClose,
}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState<boolean>(() => isUserAdmin(auth.currentUser));
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubmission, setSelectedSubmission] = useState<ExamSession | null>(null);
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'settings'>('leaderboard');

  // Realtime ranked submissions directly from Firestore onSnapshot
  const [submissions, setSubmissions] = useState<ExamSession[]>([]);
  const [isSubscribing, setIsSubscribing] = useState<boolean>(false);

  // Settings inputs (password removed)
  const [phoneInput, setPhoneInput] = useState(config.organizerPhone || '09837645');
  const [durationInput, setDurationInput] = useState(config.durationMinutes || 60);
  const [savedNotice, setSavedNotice] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ text: string; success: boolean } | null>(null);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      const authorized = isUserAdmin(user);
      setIsAuthorizedAdmin(authorized);
    });
    return () => unsubscribeAuth();
  }, []);

  // Realtime onSnapshot subscription for Admin leaderboard
  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setSubmissions([]);
      return;
    }

    setIsSubscribing(true);
    const unsubscribeSnapshot = subscribeToSubmissionsForAdmin(
      (rankedList) => {
        setSubmissions(rankedList);
        setIsSubscribing(false);
      },
      (err) => {
        console.error('Firestore admin subscription error:', err);
        setIsSubscribing(false);
      }
    );

    return () => {
      unsubscribeSnapshot();
    };
  }, [isAuthorizedAdmin]);

  const handleGoogleLogin = async () => {
    setLoginLoading(true);
    setLoginError('');
    try {
      const { user, isAdmin } = await loginAdminWithGoogle();
      setCurrentUser(user);
      setIsAuthorizedAdmin(isAdmin);
    } catch (err: any) {
      setLoginError(err?.message || 'Đăng nhập Google thất bại');
      setIsAuthorizedAdmin(false);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await logoutAdmin();
      setCurrentUser(null);
      setIsAuthorizedAdmin(false);
      onClose();
    } catch (e) {
      console.warn('Logout warning:', e);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig({
      ...config,
      organizerPhone: phoneInput.trim(),
      durationMinutes: durationInput,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleDeleteSingle = async (sub: ExamSession) => {
    const confirmName = window.confirm(
      `Xác nhận xóa bài thi của thí sinh: ${sub.candidate.fullName} (${sub.certificateCode}) khỏi cơ sở dữ liệu Cloud Firestore?`
    );
    if (!confirmName) return;

    const ok = await deleteSubmissionByAdmin(sub.id);
    if (ok) {
      setActionNotice({ text: `Đã xóa bài thi của ${sub.candidate.fullName}`, success: true });
    } else {
      setActionNotice({ text: 'Lỗi khi xóa bài thi', success: false });
    }
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleClearAll = async () => {
    const confirm1 = window.confirm(
      'CẢNH BÁO: Đồng chí có chắc chắn muốn xóa TOÀN BỘ bài thi trong cơ sở dữ liệu Cloud Firestore?'
    );
    if (!confirm1) return;

    const confirm2 = window.prompt(
      'Vui lòng gõ chữ "XOA TAT CA" để xác nhận hành động này:'
    );
    if (confirm2 !== 'XOA TAT CA') return;

    const ok = await clearAllSubmissionsByAdmin();
    await clearAllActiveSessionsByAdmin();
    if (ok) {
      setActionNotice({ text: 'Đã xóa toàn bộ bài thi trong cơ sở dữ liệu Cloud Firestore', success: true });
    } else {
      setActionNotice({ text: 'Lỗi khi xóa cơ sở dữ liệu', success: false });
    }
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Export CSV with UTF-8 BOM so Vietnamese characters display properly in Excel
  const handleExportCSV = () => {
    const headers = [
      'Xếp hạng',
      'Mã bài thi',
      'Họ và tên thí sinh',
      'Chức danh, chức vụ',
      'Điểm số (/10)',
      'Số câu đúng',
      'Tổng số câu',
      'Thời gian làm bài',
      'Thời điểm nộp bài',
    ];
    const rows = submissions.map((s, idx) => [
      idx + 1,
      s.certificateCode,
      `"${(s.candidate.fullName || '').replace(/"/g, '""')}"`,
      `"${(s.candidate.position || '').replace(/"/g, '""')}"`,
      s.score.toFixed(1),
      s.correctCount,
      s.totalQuestions,
      `"${Math.floor(s.timeSpentSeconds / 60)}p ${s.timeSpentSeconds % 60}s"`,
      `"${s.submittedAt}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `Bang_Xep_Hang_VKSND_KV3_Quang_Tri_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const filteredSubmissions = submissions.filter(
    (s) =>
      s.candidate.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.candidate.position.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.certificateCode.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Leaderboard Statistics
  const totalCount = submissions.length;
  const avgScore = totalCount > 0 ? (submissions.reduce((acc, cur) => acc + cur.score, 0) / totalCount).toFixed(1) : '0.0';
  const maxScore = totalCount > 0 ? Math.max(...submissions.map((s) => s.score)).toFixed(1) : '0.0';

  // If not logged in as authorized admin
  if (!isAuthorizedAdmin) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
        <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/20">
            <ShieldCheck className="w-7 h-7" />
          </div>

          <h3 className="text-xl font-black text-slate-800 text-center mb-1">
            Cổng Quản Trị Hệ Thống
          </h3>
          <p className="text-xs text-slate-500 text-center mb-6">
            Viện kiểm sát nhân dân khu vực 3 - Quảng Trị
          </p>

          <div className="p-3.5 bg-blue-50 border border-blue-200/80 rounded-2xl text-xs text-blue-900 mb-6 leading-relaxed">
            <div className="font-bold flex items-center gap-1.5 text-blue-950 mb-1">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Bảo mật cấp cao qua Firebase Auth & Google</span>
            </div>
            <span>
              Chỉ tài khoản Google quản trị viên được cấp phép (<strong>{ADMIN_EMAIL}</strong>) mới có quyền truy cập vào danh sách và điểm số thí sinh.
            </span>
          </div>

          {loginError && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <button
            onClick={handleGoogleLogin}
            disabled={loginLoading}
            className="w-full bg-white hover:bg-slate-50 active:scale-98 text-slate-700 font-bold py-3.5 px-4 rounded-2xl border border-slate-300 shadow-sm flex items-center justify-center gap-3 transition cursor-pointer text-sm"
          >
            {/* Google SVG Logo */}
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{loginLoading ? 'Đang xác thực Google...' : 'Đăng nhập với Google Admin'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6">
      {/* Top Banner with Admin Identity & Real-time Database Status */}
      <div className="bg-white border border-blue-100 rounded-3xl p-5 shadow-xl shadow-slate-200/50 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 w-full sm:w-auto">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-800">
                Bảng Xếp Hạng & Quản Trị Hệ Thống
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[10px] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Firestore Realtime</span>
              </span>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Quản trị viên: <strong>{currentUser?.email}</strong></span>
              <span>&bull;</span>
              <span className="text-emerald-700 font-semibold">Đã xác minh</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={handleExportCSV}
            disabled={submissions.length === 0}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            title="Xuất bảng xếp hạng sang Excel (CSV tiếng Việt chuẩn)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Xuất Excel ({submissions.length})</span>
          </button>

          <button
            onClick={handleGoogleLogout}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            title="Đăng xuất quản trị viên"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>Đăng xuất</span>
          </button>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {actionNotice && (
        <div
          className={`mb-6 p-4 rounded-2xl border text-xs sm:text-sm flex items-center gap-2.5 ${
            actionNotice.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{actionNotice.text}</span>
        </div>
      )}

      {/* Metrics Highlights */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng số bài thi</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{totalCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Thí sinh đã hoàn thành</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Điểm cao nhất</div>
          <div className="text-2xl font-black text-blue-600 mt-1">{maxScore} / 10</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Thủ khoa kỳ thi</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Điểm trung bình</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{avgScore} / 10</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Toàn đoàn</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Tiêu chí xếp hạng</div>
          <div className="text-xs font-bold text-amber-700 mt-1 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Điểm &rarr; Thời gian</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Tự động thời gian thực</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 mb-6 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'leaderboard'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Bảng Xếp Hạng ({submissions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'settings'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>Cấu Hình Kỳ Thi</span>
        </button>
      </div>

      {activeTab === 'leaderboard' ? (
        <div className="bg-white rounded-3xl p-6 border border-blue-100 shadow-xl shadow-slate-200/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Danh Sách Thí Sinh (Xếp theo Điểm & Thời gian làm bài)
              </h3>
              <p className="text-xs text-slate-500">
                Dữ liệu được cập nhật tự động trực tiếp từ Cloud Firestore
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên, chức danh, mã bài..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs font-medium focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              {searchQuery ? 'Không tìm thấy kết quả phù hợp.' : 'Chưa có bài thi nào được ghi nhận trên Cloud Firestore.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3">Hạng</th>
                    <th className="py-3 px-3">Thí sinh</th>
                    <th className="py-3 px-3">Mã bài thi</th>
                    <th className="py-3 px-3 text-center">Điểm số</th>
                    <th className="py-3 px-3 text-center">Thời gian làm</th>
                    <th className="py-3 px-3">Thời điểm nộp</th>
                    <th className="py-3 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub, idx) => {
                    const minutes = Math.floor(sub.timeSpentSeconds / 60);
                    const seconds = sub.timeSpentSeconds % 60;

                    let rankBadge = (
                      <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-xs">
                        {idx + 1}
                      </span>
                    );

                    if (idx === 0) {
                      rankBadge = (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-black text-xs flex items-center gap-1 shadow-xs">
                          <span>🥇</span>
                          <span>Hạng 1</span>
                        </span>
                      );
                    } else if (idx === 1) {
                      rankBadge = (
                        <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs flex items-center gap-1 shadow-xs">
                          <span>🥈</span>
                          <span>Hạng 2</span>
                        </span>
                      );
                    } else if (idx === 2) {
                      rankBadge = (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs flex items-center gap-1 shadow-xs">
                          <span>🥉</span>
                          <span>Hạng 3</span>
                        </span>
                      );
                    }

                    return (
                      <tr key={sub.id || idx} className="hover:bg-blue-50/30 transition">
                        <td className="py-3 px-3 whitespace-nowrap">{rankBadge}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900 uppercase">{sub.candidate.fullName}</div>
                          <div className="text-[11px] text-slate-500">{sub.candidate.position}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                          {sub.certificateCode}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="px-2 py-1 rounded-lg bg-blue-50 text-blue-800 font-black text-sm">
                            {sub.score.toFixed(1)}/10
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {sub.correctCount}/{sub.totalQuestions} câu
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono whitespace-nowrap">
                          <span className="font-medium text-slate-700">
                            {minutes}p {seconds}s
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{sub.submittedAt}</td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedSubmission(sub)}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition cursor-pointer"
                              title="Xem chi tiết câu trả lời"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => generateCandidateAnswerSheetPDF(sub, config)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                              title="Tải tệp PDF câu trả lời"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteSingle(sub)}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition cursor-pointer"
                              title="Xóa bài thi này khỏi Cloud Firestore"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Settings Tab (Password removed) */
        <div className="bg-white rounded-3xl p-6 border border-blue-100 shadow-xl shadow-slate-200/50 max-w-xl">
          <h3 className="text-base font-bold text-slate-800 mb-1">Cấu Hình Thông Số Kỳ Thi</h3>
          <p className="text-xs text-slate-500 mb-4">
            Được bảo vệ bởi tài khoản quản trị Google ({ADMIN_EMAIL})
          </p>

          {savedNotice && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>Đã lưu thành công cấu hình kỳ thi!</span>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Số điện thoại tiếp nhận (BTC)
              </label>
              <input
                type="text"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800 font-mono font-bold focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Thời gian làm bài (Phút)
              </label>
              <input
                type="number"
                min="5"
                max="180"
                value={durationInput}
                onChange={(e) => setDurationInput(parseInt(e.target.value) || 60)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu Cấu Hình</span>
              </button>

              {submissions.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs text-red-600 hover:text-red-700 hover:underline cursor-pointer font-semibold"
                >
                  Xóa sạch toàn bộ bài thi trên Firestore
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Detail Submission Modal for Organizer */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Chi Tiết Bài Thi: {selectedSubmission.candidate.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedSubmission.candidate.position} &bull; Điểm: <strong className="text-blue-700 font-bold">{selectedSubmission.score}/10</strong> ({selectedSubmission.correctCount}/{selectedSubmission.totalQuestions} câu) &bull; Thời gian: {Math.floor(selectedSubmission.timeSpentSeconds / 60)}p {selectedSubmission.timeSpentSeconds % 60}s
                </p>
              </div>
              <button
                onClick={() => setSelectedSubmission(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4 pr-1 text-xs">
              {selectedSubmission.questions.map((q, idx) => {
                const selected = selectedSubmission.answers[q.displayIndex];
                const isCorrect = selected === q.correctOptionId;
                return (
                  <div
                    key={q.displayIndex}
                    className={`p-3.5 rounded-2xl border ${
                      isCorrect ? 'bg-emerald-50/60 border-emerald-200' : 'bg-red-50/60 border-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold mb-1">
                      <span className="text-slate-800">Câu {idx + 1}: {q.question}</span>
                      <span className={isCorrect ? 'text-emerald-700 font-bold' : 'text-red-700 font-bold'}>
                        {isCorrect ? '✓ Đúng (+0.2)' : '✗ Sai (0)'}
                      </span>
                    </div>
                    <div className="space-y-1 mt-2">
                      {q.options.map((opt) => (
                        <div
                          key={opt.id}
                          className={`px-2.5 py-1 rounded-lg flex items-center gap-2 ${
                            opt.id === q.correctOptionId
                              ? 'bg-emerald-100/90 text-emerald-900 font-bold'
                              : opt.id === selected
                              ? 'bg-red-100 text-red-900 line-through'
                              : 'text-slate-600'
                          }`}
                        >
                          <span className="font-mono font-bold">{opt.id}.</span>
                          <span>{opt.text}</span>
                          {opt.id === q.correctOptionId && (
                            <span className="text-[10px] text-emerald-800 ml-auto font-bold">(Đáp án đúng)</span>
                          )}
                          {opt.id === selected && opt.id !== q.correctOptionId && (
                            <span className="text-[10px] text-red-800 ml-auto font-medium">(Thí sinh chọn)</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => generateCandidateAnswerSheetPDF(selectedSubmission, config)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải File PDF câu trả lời này</span>
              </button>

              <button
                onClick={() => setSelectedSubmission(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
