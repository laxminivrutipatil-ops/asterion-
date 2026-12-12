import React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Play,
  Radio,
  XCircle,
} from 'lucide-react';
import type { CitizenAssignment } from '../../types/rescue';
import { getActionAvailability } from '../../utils/rescueWorkflow';

interface BottomActionBarProps {
  selectedAssignment: CitizenAssignment | null;
  busy?: boolean;
  onAcceptRequest: () => void;
  onOpenRejectDialog: () => void;
  onStartRescue: () => void;
  onOpenReportUnsafeDialog: () => void;
  onOpenReportInaccessibleDialog: () => void;
  onOpenMarkRescuedDialog: () => void;
}

type ButtonVariant =
  | 'accept'
  | 'reject'
  | 'start'
  | 'in_progress'
  | 'unsafe'
  | 'inaccessible'
  | 'rescued';

interface PopActionButtonProps {
  variant: ButtonVariant;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  staggerIndex: number;
  emphasisPulse?: boolean;
  fullSize?: boolean;
  testId?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  accept:
    'bg-gradient-to-b from-blue-600 to-blue-700 text-white border-b-[4px] border-b-blue-900 ring-1 ring-inset ring-white/20 shadow-[0_6px_16px_-4px_rgba(29,78,216,0.45)] hover:from-blue-500 hover:to-blue-700 hover:shadow-[0_12px_26px_-4px_rgba(29,78,216,0.58)] active:border-b-[2px]',
  reject:
    'bg-gradient-to-b from-red-500 to-red-600 text-white border-b-[4px] border-b-red-800 ring-1 ring-inset ring-white/20 shadow-[0_6px_16px_-4px_rgba(220,38,38,0.42)] hover:from-red-500 hover:to-red-700 hover:shadow-[0_12px_26px_-4px_rgba(220,38,38,0.55)] active:border-b-[2px]',
  start:
    'bg-gradient-to-b from-blue-600 to-blue-700 text-white border-b-[4px] border-b-blue-900 ring-1 ring-inset ring-white/20 shadow-[0_6px_16px_-4px_rgba(29,78,216,0.45)] hover:from-blue-500 hover:to-blue-700 hover:shadow-[0_12px_24px_-4px_rgba(29,78,216,0.55)] active:border-b-[2px]',
  in_progress:
    'bg-blue-50 text-blue-800 border-2 border-blue-300 shadow-xs cursor-default',
  unsafe:
    'bg-gradient-to-b from-orange-500 to-orange-600 text-white border-b-[4px] border-b-orange-800 ring-1 ring-inset ring-white/20 shadow-[0_6px_16px_-4px_rgba(234,88,12,0.42)] hover:from-orange-400 hover:to-orange-600 hover:shadow-[0_12px_24px_-4px_rgba(234,88,12,0.55)] active:border-b-[2px]',
  inaccessible:
    'bg-white text-red-700 border-2 border-red-500 border-b-[4px] border-b-red-700 shadow-[0_5px_14px_-4px_rgba(220,38,38,0.22)] hover:bg-red-50 hover:shadow-[0_10px_22px_-4px_rgba(220,38,38,0.34)] active:border-b-[2px]',
  rescued:
    'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white border-b-[4px] border-b-emerald-900 ring-1 ring-inset ring-white/25 shadow-[0_6px_18px_-4px_rgba(5,150,105,0.48)] hover:from-emerald-400 hover:to-emerald-600 hover:shadow-[0_12px_26px_-4px_rgba(5,150,105,0.62)] active:border-b-[2px]',
};

const PopActionButton: React.FC<PopActionButtonProps> = ({
  variant,
  label,
  icon,
  onClick,
  disabled = false,
  staggerIndex,
  emphasisPulse = false,
  fullSize = false,
  testId,
}) => {
  const isInteractive = !disabled && variant !== 'in_progress';

  return (
    <motion.button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      initial={{ opacity: 0, scale: 0.78, y: 18 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        scale: 0.86,
        y: 10,
        transition: { duration: 0.14, ease: 'easeIn' },
      }}
      transition={{
        type: 'spring',
        stiffness: 430,
        damping: 19,
        mass: 0.85,
        delay: staggerIndex * 0.055,
      }}
      whileHover={
        isInteractive
          ? {
              y: -3.5,
              scale: 1.035,
              transition: { type: 'spring', stiffness: 480, damping: 16 },
            }
          : undefined
      }
      whileTap={
        isInteractive
          ? {
              y: 2,
              scale: 0.955,
              transition: { type: 'spring', stiffness: 650, damping: 24 },
            }
          : undefined
      }
      className={`group relative overflow-hidden inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-normal sm:tracking-wide leading-tight text-center rounded-xl whitespace-normal sm:whitespace-nowrap select-none transition-shadow duration-200 w-full lg:w-auto cursor-pointer ${
        fullSize
          ? 'px-3 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm min-h-[48px] sm:min-h-[50px]'
          : 'px-2.5 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-sm min-h-[48px]'
      } ${
        disabled && variant !== 'in_progress'
          ? 'bg-slate-200 text-slate-500 border-b-[3px] border-b-slate-300 cursor-not-allowed shadow-none'
          : VARIANT_CLASSES[variant]
      }`}
    >
      {isInteractive && emphasisPulse && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-white/55 animate-pop-halo"
        />
      )}

      {isInteractive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/28 to-transparent -translate-x-[160%] group-hover:translate-x-[360%] transition-transform duration-700 ease-out"
        />
      )}

      <span className="relative z-10 shrink-0 inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-115">
        {icon}
      </span>
      <span className="relative z-10 min-w-0">{label}</span>
    </motion.button>
  );
};

export const BottomActionBar: React.FC<BottomActionBarProps> = ({
  selectedAssignment,
  busy = false,
  onAcceptRequest,
  onOpenRejectDialog,
  onStartRescue,
  onOpenReportUnsafeDialog,
  onOpenReportInaccessibleDialog,
  onOpenMarkRescuedDialog,
}) => {
  const actions = getActionAvailability(selectedAssignment);
  const modeKey = `${actions.mode}-${selectedAssignment?.id ?? 'none'}`;
  const isInProgress = selectedAssignment?.status === 'Rescue In Progress';

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="bg-white/95 backdrop-blur-xs border-t border-[#DCE6F2] shadow-[0_-6px_22px_rgba(15,41,74,0.08)] sticky bottom-0 z-[550]"
        role="region"
        aria-label="Rescue request actions"
        data-testid="bottom-action-bar"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3">
          {/* Selected Context Summary */}
          <div className="hidden sm:flex items-center gap-3 min-w-0">
            <AnimatePresence mode="wait">
              {selectedAssignment ? (
                <motion.div
                  key={`${selectedAssignment.id}-${selectedAssignment.status}`}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ duration: 0.18 }}
                  className="min-w-0"
                >
                  <div className="text-sm font-bold text-[#0B1F3A] truncate">
                    {selectedAssignment.citizenName}{' '}
                    <span className="font-mono-tabular font-semibold text-slate-500">
                      ({selectedAssignment.requestId})
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center gap-1.5">
                    <span>
                      Status:{' '}
                      <strong className="text-[#0B1F3A]">
                        {selectedAssignment.status}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        selectedAssignment.priority === 'High'
                          ? 'text-red-700'
                          : selectedAssignment.priority === 'Medium'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {selectedAssignment.priority} Priority
                    </span>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="no-selection"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-sm font-medium text-slate-500"
                >
                  {actions.statusMessage}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Animated Action Button Groups */}
          <AnimatePresence mode="wait">
            {(actions.mode === 'decision' || actions.mode === 'none') && (
              <motion.div
                key={modeKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.14 } }}
                className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-3 w-full lg:w-auto lg:min-w-[450px]"
              >
                <PopActionButton
                  variant="accept"
                  label="ACCEPT REQUEST"
                  icon={<Check className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />}
                  onClick={onAcceptRequest}
                  disabled={!actions.canAccept || busy}
                  staggerIndex={0}
                  emphasisPulse={
                    actions.canAccept && selectedAssignment?.priority === 'High'
                  }
                  fullSize
                  testId="btn-accept-request"
                />

                <PopActionButton
                  variant="reject"
                  label="REJECT REQUEST"
                  icon={<XCircle className="w-4 h-4 stroke-[2.3]" aria-hidden="true" />}
                  onClick={onOpenRejectDialog}
                  disabled={!actions.canReject || busy}
                  staggerIndex={1}
                  fullSize
                  testId="btn-reject-request"
                />
              </motion.div>
            )}

            {actions.mode === 'progress' && (
              <motion.div
                key={modeKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.14 } }}
                className="grid grid-cols-2 items-stretch lg:flex lg:flex-wrap lg:items-center gap-2 sm:gap-2.5 w-full lg:w-auto"
              >
                <PopActionButton
                  variant={actions.canStartRescue ? 'start' : 'in_progress'}
                  label={
                    actions.canStartRescue
                      ? 'START RESCUE'
                      : 'RESCUE IN PROGRESS'
                  }
                  icon={
                    actions.canStartRescue ? (
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Radio
                        className="w-4 h-4 animate-pulse text-blue-600"
                        aria-hidden="true"
                      />
                    )
                  }
                  onClick={onStartRescue}
                  disabled={!actions.canStartRescue || busy}
                  staggerIndex={0}
                  emphasisPulse={actions.canStartRescue}
                  testId="btn-start-rescue"
                />

                <PopActionButton
                  variant="unsafe"
                  label="REPORT ROUTE UNSAFE"
                  icon={
                    <AlertTriangle
                      className="w-4 h-4 stroke-[2.3]"
                      aria-hidden="true"
                    />
                  }
                  onClick={onOpenReportUnsafeDialog}
                  disabled={!actions.canReportUnsafeRoute || busy}
                  staggerIndex={1}
                  testId="btn-report-unsafe"
                />

                <PopActionButton
                  variant="inaccessible"
                  label="REPORT INACCESSIBLE"
                  icon={<Ban className="w-4 h-4 stroke-[2.3]" aria-hidden="true" />}
                  onClick={onOpenReportInaccessibleDialog}
                  disabled={!actions.canReportInaccessible || busy}
                  staggerIndex={2}
                  testId="btn-report-inaccessible"
                />

                <PopActionButton
                  variant="rescued"
                  label="MARK RESCUED"
                  icon={
                    <CheckCircle2
                      className="w-4 h-4 stroke-[2.4]"
                      aria-hidden="true"
                    />
                  }
                  onClick={onOpenMarkRescuedDialog}
                  disabled={!actions.canMarkRescued || busy}
                  staggerIndex={3}
                  emphasisPulse={isInProgress}
                  testId="btn-mark-rescued"
                />
              </motion.div>
            )}

            {actions.mode === 'terminal' && (
              <motion.div
                key={modeKey}
                initial={{ opacity: 0, scale: 0.9, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="flex items-center justify-between gap-3 w-full lg:w-auto px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200"
              >
                <span className="text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                  {actions.statusMessage}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
};
