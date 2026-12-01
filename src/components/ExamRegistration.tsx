import React, { useState, useEffect } from 'react';
import { CandidateInfo, ContestConfig, ExamSession } from '../types/quiz';
import {
  Shield,
  Clock,
  Shuffle,
  CheckCircle,
  ArrowRight,
  UserCheck,
  AlertCircle,
  Database,
  Search,
  FileText,
  RotateCcw,
  Sparkles,
  Eye,
  Calendar,
  Lock,
} from 'lucide-react';
import { generateCandidateAnswerSheetPDF, formatDuration } from '../utils/pdfGenerator';
import {
  makeCandidateDocId,
  getSubmissionByCandidateId,
  getSubmissionByCertCode,
  getActiveSessionByCandidateId,
} from '../services/firebase';

interface ExamRegistrationProps {
  config: ContestConfig;
  totalQuestions: number;
  submissions: ExamSession[];
  onStartExam: (candidate: CandidateInfo) => void;
  onViewResult: (session: ExamSession) => void;
  onResumeSession?: (session: ExamSession) => void;
}

export const ExamRegistration: React.FC<ExamRegistrationProps> = ({
  config,
  submissions,
  onStartExam,
  onViewResult,
  onResumeSession,
}) => {
  const [activeTab, setActiveTab] = useState<'register' | 'lookup'>('register');
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('');
  const [error, setError] = useState('');

  // Live state for in-progress or submitted exams detected via direct getDoc
  const [detectedActiveSession, setDetectedActiveSession] = useState<ExamSession | null>(null);
  const [detectedSubmission, setDetectedSubmission] = useState<ExamSession | null>(null);
  const [isCheckingDirect, setIsCheckingDirect] = useState(false);

  // Tab 2 Lookup states (direct getDoc only, NO list)
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupPosition, setLookupPosition] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<ExamSession | null>(null);
  const [lookupError, setLookupError] = useState('');

  // Debounced direct getDoc lookup when candidate types their name and position
  useEffect(() => {
    const trimmedName = fullName.trim();
    if (trimmedName.length < 3) {
      setDetectedActiveSession(null);
      setDetectedSubmission(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsCheckingDirect(true);
      const candId = makeCandidateDocId(trimmedName, position.trim());

      try {
        // 1. Direct get on submissions/{candidateId} (Rule: allow get: if true)
        const sub = await getSubmissionByCandidateId(candId);
        setDetectedSubmission(sub);

        // 2. Direct get on activeSessions/{candidateId} (Rule: allow get: if true)
        if (!sub) {
          const active = await getActiveSessionByCandidateId(candId);
          setDetectedActiveSession(active);
        } else {
          setDetectedActiveSession(null);
        }
      } catch (err) {
        console.warn('Direct check error:', err);
      } finally {
        setIsCheckingDirect(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [fullName, position]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) {
      setError('Đồng chí vui lòng điền đầy đủ Họ và tên.');
      return;
    }

    if (!position.trim()) {
      setError('Đồng chí vui lòng điền Chức danh, chức vụ công tác.');
      return;
    }

    // Direct check if candidate has already submitted
    const candId = makeCandidateDocId(fullName.trim(), position.trim());
    const existing = await getSubmissionByCandidateId(candId);
    if (existing) {
      setDetectedSubmission(existing);
      setError(
        `Đồng chí đã hoàn thành và nộp bài thi trước đó (Mã: ${existing.certificateCode}, Điểm: ${existing.score}/10). Theo quy chế, mỗi thí sinh chỉ được nộp bài 1 lần duy nhất!`
      );
      return;
    }

    onStartExam({
      fullName: fullName.trim(),
      position: position.trim(),
    });
  };

  // Direct GET lookup in Tab 2
  const handlePerformLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = lookupQuery.trim();
    if (!query) {
      setLookupError('Vui lòng nhập Mã bài thi hoặc Họ và tên thí sinh.');
      return;
    }

    setLookupLoading(true);
    setLookupError('');
    setLookupResult(null);

    try {
      let found: ExamSession | null = null;

      // 1. If format resembles certificate code (contains VKS3 or -)
      if (query.toUpperCase().includes('VKS') || query.includes('-')) {
        found = await getSubmissionByCertCode(query.toUpperCase());
      }

      // 2. If not found by cert code, try by candidate ID from name + position
      if (!found) {
        const candId = makeCandidateDocId(query, lookupPosition.trim());
        found = await getSubmissionByCandidateId(candId);
      }

      // 3. Fallback: check locally stored submissions on this device
      if (!found) {
        found =
          submissions.find(
            (s) =>
              s.certificateCode.toLowerCase() === query.toLowerCase() ||
              s.candidate.fullName.toLowerCase() === query.toLowerCase()
          ) || null;
      }

      if (found) {
        setLookupResult(found);
      } else {
        setLookupError(
          'Không tìm thấy bài thi với thông tin đã nhập. Vui lòng kiểm tra lại chính xác Mã bài thi hoặc Họ và tên.'
        );
      }
    } catch (err: any) {
      setLookupError('Có lỗi khi tra cứu dữ liệu từ Cloud Firestore.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8">
      {/* Hero Card */}
      <div className="bg-gradient-to-br from-blue-600 via-sky-600 to-cyan-500 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-blue-500/15 mb-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-semibold uppercase tracking-wider mb-3">
            <Shield className="w-3.5 h-3.5" />
            <span>{config.organizer}</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
            {config.title}
          </h2>
          <p className="text-base sm:text-lg text-sky-100 font-medium max-w-2xl mb-6">
            “{config.subTitle}”
          </p>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-white mb-0.5">
                <Clock className="w-4 h-4 text-amber-300" />
                <span className="text-lg font-bold">{config.durationMinutes}</span>
              </div>
              <div className="text-[11px] text-sky-100">Phút làm bài</div>
            </div>

            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-white mb-0.5">
                <CheckCircle className="w-4 h-4 text-emerald-300" />
                <span className="text-lg font-bold">{config.questionsCount}</span>
              </div>
              <div className="text-[11px] text-sky-100">Câu hỏi trắc nghiệm</div>
            </div>

            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-white mb-0.5">
                <Shuffle className="w-4 h-4 text-cyan-200" />
                <span className="text-xs font-bold uppercase">Xáo trộn</span>
              </div>
              <div className="text-[11px] text-sky-100">Ngẫu nhiên mỗi đề</div>
            </div>

            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-white mb-0.5">
                <Database className="w-4 h-4 text-emerald-300" />
                <span className="text-xs font-bold uppercase">Firestore</span>
              </div>
              <div className="text-[10px] text-sky-100">Bảo mật đa thiết bị</div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 mb-6 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('register')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'register'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Đăng Ký & Bắt Đầu Làm Bài</span>
        </button>

        <button
          onClick={() => setActiveTab('lookup')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer relative ${
            activeTab === 'lookup'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>Tra Cứu Bài Thi Của Bạn</span>
        </button>
      </div>

      {activeTab === 'register' ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left: Input Form */}
          <div className="md:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-blue-100 shadow-xl shadow-slate-200/50">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-6">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Thông Tin Thí Sinh Dự Thi</h3>
                <p className="text-xs text-slate-500">Mỗi thí sinh chỉ được nộp bài 1 lần duy nhất</p>
              </div>
            </div>

            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-700 text-xs sm:text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Direct check detection: Candidate already submitted */}
            {detectedSubmission && (
              <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs animate-in fade-in">
                <div className="flex items-center gap-2 font-bold text-emerald-900 mb-1">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Đồng chí đã hoàn thành bài thi trên hệ thống</span>
                </div>
                <p className="text-emerald-800 mb-2">
                  Mã bài thi: <strong>{detectedSubmission.certificateCode}</strong> &bull; Điểm số: <strong>{detectedSubmission.score}/10</strong> ({detectedSubmission.correctCount}/{detectedSubmission.totalQuestions} câu). Nộp lúc: {detectedSubmission.submittedAt}.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onViewResult(detectedSubmission)}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem lại kết quả & Giấy xác nhận</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => generateCandidateAnswerSheetPDF(detectedSubmission, config)}
                    className="bg-white hover:bg-emerald-100/60 border border-emerald-300 text-emerald-800 font-semibold py-2 px-3 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Tải PDF câu trả lời</span>
                  </button>
                </div>
              </div>
            )}

            {/* Direct check detection: In-progress session detected */}
            {detectedActiveSession && !detectedSubmission && (
              <div className="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs animate-in fade-in">
                <div className="flex items-center gap-2 font-bold text-amber-950 mb-1">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Phát hiện bài thi đang làm dở của đồng chí!</span>
                </div>
                <p className="text-amber-800 mb-3">
                  Hệ thống ghi nhận đồng chí <strong>{detectedActiveSession.candidate.fullName}</strong> đang có bài thi chưa nộp (đã làm{' '}
                  {Object.keys(detectedActiveSession.answers || {}).length}/{detectedActiveSession.totalQuestions} câu).
                </p>
                {onResumeSession && (
                  <button
                    type="button"
                    onClick={() => onResumeSession(detectedActiveSession)}
                    className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm transition active:scale-95"
                  >
                    <span>Tiếp tục làm bài ngay trên thiết bị này &rarr;</span>
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleStart} className="space-y-5">
              {/* 1. Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Họ và tên thí sinh <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ví dụ: Nguyễn Văn Hùng"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-blue-500 rounded-2xl px-4 py-3 text-slate-800 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition"
                />
              </div>

              {/* 2. Position */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Chức danh, chức vụ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Kiểm sát viên, Kiểm tra viên, Chuyên viên..."
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-blue-500 rounded-2xl px-4 py-3 text-slate-800 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  * Họ tên và chức vụ tạo định danh duy nhất của đồng chí theo quy chế thi.
                </p>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={Boolean(detectedSubmission)}
                className={`w-full mt-3 font-bold py-3.5 px-6 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition duration-200 text-sm sm:text-base ${
                  detectedSubmission
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-blue-500/25 cursor-pointer active:scale-[0.99]'
                }`}
              >
                <span>
                  {detectedSubmission
                    ? 'Đồng chí đã nộp bài (Không thể thi lại)'
                    : `Bắt Đầu Làm Bài Thi (${config.durationMinutes} Phút)`}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>
          </div>

          {/* Right: Security & Rules */}
          <div className="md:col-span-5 space-y-4">
            <div className="bg-white rounded-3xl p-6 border border-blue-100 shadow-xl shadow-slate-200/50">
              <h4 className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4" />
                <span>Quy Chế & Bảo Mật Kỳ Thi</span>
              </h4>
              <ul className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    <strong>Nộp bài 1 lần duy nhất:</strong> Hệ thống khóa ghi đè bài thi trên Cloud Firestore. Mỗi thí sinh chỉ có 1 lượt làm bài chính thức.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    <strong>Bảo mật danh sách:</strong> Dữ liệu kết quả toàn đoàn chỉ quản trị viên có thẩm quyền mới được xem; thí sinh tra cứu trực tiếp theo mã hoặc họ tên.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    <strong>Tải file PDF câu trả lời:</strong> Sau khi nộp bài, đồng chí tải trực tiếp file PDF lưu lại toàn bộ các phương án đã chọn.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    <strong>Thời gian làm bài:</strong> <strong>{config.durationMinutes} phút</strong> đếm ngược liên tục. Khi hết giờ, hệ thống tự động lưu và nộp bài.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100 text-xs text-emerald-900 flex items-start gap-2.5">
              <Database className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-950 mb-0.5">Cloud Firestore Hardened:</div>
                <div>Đã siết chặt quy tắc bảo mật theo tiêu chuẩn ABAC của Viện kiểm sát nhân dân khu vực 3 - Quảng Trị.</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Tab 2: Tra Cứu Trực Tiếp (Direct getDoc, NO list) */
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-blue-100 shadow-xl shadow-slate-200/50">
          <div className="border-b border-slate-100 pb-5 mb-6">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Search className="w-5 h-5 text-blue-600" />
              <span>Tra Cứu Kết Quả & Giấy Xác Nhận Bài Thi</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Truy vấn trực tiếp tài liệu bài thi của đồng chí theo Mã bài thi hoặc Họ và tên (Bảo mật: không công khai danh sách toàn đoàn)
            </p>
          </div>

          <form onSubmit={handlePerformLookup} className="space-y-4 max-w-xl mb-6">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Mã bài thi hoặc Họ và tên thí sinh <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="VD: VKS3-QT-2026-1234 hoặc Nguyễn Văn Hùng"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Chức danh, chức vụ (nếu tra cứu theo họ tên)
              </label>
              <input
                type="text"
                placeholder="VD: Kiểm sát viên (bỏ trống nếu đã điền mã bài thi)"
                value={lookupPosition}
                onChange={(e) => setLookupPosition(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={lookupLoading}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs sm:text-sm rounded-xl transition cursor-pointer flex items-center gap-2 shadow-sm"
            >
              <Search className="w-4 h-4" />
              <span>{lookupLoading ? 'Đang tra cứu Firestore...' : 'Tra Cứu Bài Thi'}</span>
            </button>
          </form>

          {lookupError && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5 mb-6">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
              <span>{lookupError}</span>
            </div>
          )}

          {/* Looked up Submission Card */}
          {lookupResult && (
            <div className="p-5 rounded-2xl border-2 border-blue-200 bg-blue-50/20 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-slate-900 uppercase">
                    {lookupResult.candidate.fullName}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-xs font-bold">
                    {lookupResult.certificateCode}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                  <div>Chức vụ: <strong>{lookupResult.candidate.position}</strong></div>
                  <div>
                    Điểm số: <strong className="text-blue-700 font-bold">{lookupResult.score}/10</strong> ({lookupResult.correctCount}/{lookupResult.totalQuestions} câu đúng)
                  </div>
                  <div>Thời gian làm bài: {formatDuration(lookupResult.timeSpentSeconds)} &bull; Nộp lúc: {lookupResult.submittedAt}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onViewResult(lookupResult)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer active:scale-95"
                >
                  <Eye className="w-4 h-4" />
                  <span>Xem Giấy Xác Nhận</span>
                </button>
                <button
                  onClick={() => generateCandidateAnswerSheetPDF(lookupResult, config)}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Tải PDF Câu Trả Lời</span>
                </button>
              </div>
            </div>
          )}

          {/* Recent local submissions on this device */}
          {submissions.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
                Bài thi vừa làm trên thiết bị này:
              </h4>
              <div className="space-y-2.5">
                {submissions.map((sub, idx) => (
                  <div
                    key={sub.id || idx}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-800 uppercase">{sub.candidate.fullName}</span>{' '}
                      <span className="text-slate-500 font-mono">({sub.certificateCode})</span>
                      <div className="text-[11px] text-slate-400">
                        {sub.submittedAt} &bull; Điểm: <strong>{sub.score}/10</strong>
                      </div>
                    </div>
                    <button
                      onClick={() => onViewResult(sub)}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs cursor-pointer"
                    >
                      Xem lại
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
