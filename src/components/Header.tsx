import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, LogOut, Cloud, RefreshCw, Maximize2, Minimize2 } from 'lucide-react';

interface HeaderProps {
  isAdminLoggedIn: boolean;
  onAdminToggle: () => void;
  showAdminView: boolean;
  submissionsCount?: number;
  onRefresh?: () => Promise<void>;
}

export const Header: React.FC<HeaderProps> = ({
  isAdminLoggedIn,
  onAdminToggle,
  showAdminView,
  submissionsCount = 0,
  onRefresh,
}) => {
  const [spinning, setSpinning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => typeof document !== 'undefined' && !!document.fullscreenElement);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* Trình duyệt không hỗ trợ hoặc bị chặn */
    }
  };

  const handleRefreshClick = async () => {
    if (onRefresh && !spinning) {
      setSpinning(true);
      await onRefresh();
      setTimeout(() => setSpinning(false), 600);
    }
  };

  return (
    <header className="bg-white border-b border-blue-100 shadow-xs sticky top-0 z-40">
      {/* Top Bright Cyan/Blue Ribbon */}
      <div className="bg-gradient-to-r from-blue-700 via-sky-600 to-cyan-600 px-4 py-1.5 text-white text-xs">
        <div className="w-full px-0 sm:px-2 lg:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium tracking-wide">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
            <span>HỆ THỐNG THI TRẮC NGHIỆM TRỰC TUYẾN &bull; VIỆN KIỂM SÁT NHÂN DÂN KHU VỰC 3 - QUẢNG TRỊ</span>
          </div>
          <span className="text-[11px] text-sky-100 hidden sm:inline font-medium">
            Kỳ thi: Chuyển đổi số & An toàn thông tin
          </span>
        </div>
      </div>

      {/* Main Header Content */}
      <div className="w-full px-4 sm:px-6 lg:px-10 py-3">
        <div className="flex items-center justify-between gap-4">
          {/* Logo & Title */}
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-sky-600 to-cyan-500 p-0.5 shadow-md shadow-blue-500/20 shrink-0 flex items-center justify-center">
              <div className="w-full h-full rounded-[14px] bg-white flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7 text-blue-700" />
              </div>
            </div>

            <div>
              <div className="text-[11px] sm:text-xs font-bold text-red-600 uppercase tracking-wide">
                VIỆN KIỂM SÁT NHÂN DÂN KHU VỰC 3 - QUẢNG TRỊ
              </div>
              <h1 className="text-base sm:text-lg md:text-xl font-extrabold text-slate-800 tracking-tight">
                Cuộc Thi: “Nâng Cao Nhận Thức, Kỹ Năng Số & Bảo Đảm An Toàn Thông Tin”
              </h1>
            </div>
          </div>

          {/* Right Header Badges & Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Live Cloud Multi-Device Sync Indicator */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 shadow-xs">
              <Cloud className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cơ sở dữ liệu đám mây: {submissionsCount} bài</span>
            </div>

            {onRefresh && (
              <button
                onClick={handleRefreshClick}
                title="Đồng bộ dữ liệu đa thiết bị từ máy chủ"
                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition cursor-pointer text-xs font-semibold flex items-center gap-1 shadow-xs active:scale-95"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${spinning ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">Đồng bộ</span>
              </button>
            )}

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition cursor-pointer text-xs font-semibold flex items-center gap-1 shadow-xs active:scale-95"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-blue-600" />
              )}
              <span className="hidden md:inline">{isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}</span>
            </button>

            {/* Organizer Lock Toggle */}
            <button
              onClick={onAdminToggle}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 border ${
                showAdminView
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border-slate-200'
              }`}
              title="Dành riêng cho Ban Tổ Chức"
            >
              {isAdminLoggedIn ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-white" />
                  <span className="hidden sm:inline">Quản Trị Viên</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Ban Tổ Chức</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

