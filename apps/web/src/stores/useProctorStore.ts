import { create } from 'zustand';
import { ProctorViolationType } from '@mines-quiz/types';

interface ProctorState {
  isCameraActive: boolean;
  isFaceCalibrated: boolean;
  referenceFaceSnapshot: string | null;
  violationsCount: number;
  maxAllowedViolations: number;
  faceAbsenceCount: number;
  maxAllowedFaceAbsences: number;
  lipMovementCount: number;
  maxAllowedLipMovements: number;
  faceMovementCount: number;
  maxAllowedFaceMovements: number;
  activeAlert: string | null;
  activeAlertSeverity?: 'critical' | 'warning' | 'info';
  recentViolations: { type: ProctorViolationType; message: string; timestamp: string }[];
  isTerminated: boolean;

  setCameraActive: (active: boolean) => void;
  setFaceCalibrated: (snapshot: string | null, attemptId?: string) => void;
  hydrateCalibration: (attemptId?: string) => void;
  resetFaceCalibration: () => void;
  setMaxAllowedViolations: (max: number) => void;
  reportViolation: (type: ProctorViolationType, message: string) => void;
  reportWarning: (type: ProctorViolationType, message: string) => void;
  reportFaceAbsence: (message?: string) => void;
  reportLipMovement: (message?: string) => void;
  reportFaceMovement: (message?: string) => void;
  terminateImmediately: (reason: string, type?: ProctorViolationType) => void;
  clearActiveAlert: () => void;
  resetProctor: () => void;
}

export const useProctorStore = create<ProctorState>((set, get) => ({
  isCameraActive: false,
  isFaceCalibrated: false,
  referenceFaceSnapshot: null,
  violationsCount: 0,
  maxAllowedViolations: 10,
  faceAbsenceCount: 0,
  maxAllowedFaceAbsences: 1,
  lipMovementCount: 0,
  maxAllowedLipMovements: 1,
  faceMovementCount: 0,
  maxAllowedFaceMovements: 1,
  activeAlert: null,
  activeAlertSeverity: undefined,
  recentViolations: [],
  isTerminated: false,

  setCameraActive: (active) => set({ isCameraActive: active }),
  setFaceCalibrated: (snapshot, attemptId) => {
    if (typeof window !== 'undefined' && attemptId) {
      try {
        sessionStorage.setItem(`mines_calibrated_${attemptId}`, snapshot || 'true');
      } catch {}
    }
    set({
      isFaceCalibrated: true,
      referenceFaceSnapshot: snapshot,
      isTerminated: false,
      violationsCount: 0,
      faceAbsenceCount: 0,
      lipMovementCount: 0,
      faceMovementCount: 0,
      activeAlert: null,
      activeAlertSeverity: undefined,
      recentViolations: [],
    });
  },
  hydrateCalibration: (attemptId) => {
    if (typeof window === 'undefined' || !attemptId) return;
    try {
      const saved = sessionStorage.getItem(`mines_calibrated_${attemptId}`);
      if (saved) {
        set({
          isFaceCalibrated: true,
          referenceFaceSnapshot: saved === 'true' ? null : saved,
        });
      }
    } catch {}
  },
  resetFaceCalibration: () => set({ isFaceCalibrated: false, referenceFaceSnapshot: null }),
  setMaxAllowedViolations: (max) => set({ maxAllowedViolations: max }),

  reportViolation: (type, message) => {
    const { violationsCount, maxAllowedViolations, recentViolations } = get();
    const newCount = violationsCount + 1;
    const isTerminated = newCount >= maxAllowedViolations;

    set({
      violationsCount: newCount,
      activeAlert: message,
      activeAlertSeverity: 'critical',
      isTerminated,
      recentViolations: [
        { type, message, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  reportWarning: (type, message) => {
    const { recentViolations } = get();
    set({
      activeAlert: message,
      activeAlertSeverity: 'warning',
      recentViolations: [
        { type, message, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  reportFaceAbsence: (message) => {
    const { faceAbsenceCount, recentViolations } = get();
    const newAbsenceCount = faceAbsenceCount + 1;
    const isTerminated = newAbsenceCount > 1;

    let alertMessage: string;
    if (isTerminated) {
      alertMessage = 'Disqualification: Candidate face was absent from camera frame (Strike 2 of 2). Examination terminated.';
    } else {
      alertMessage = message || 'Warning: Face not detected in camera frame (Strike 1 of 2). Please align your face inside the camera view immediately.';
    }

    set({
      faceAbsenceCount: newAbsenceCount,
      activeAlert: alertMessage,
      activeAlertSeverity: isTerminated ? 'critical' : 'warning',
      isTerminated,
      recentViolations: [
        { type: 'no_face', message: alertMessage, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  reportLipMovement: (message) => {
    const { lipMovementCount, recentViolations } = get();
    const newCount = lipMovementCount + 1;
    const isTerminated = newCount > 1;

    const alertMessage = isTerminated
      ? 'Disqualification: Second instance of mouth / lip movement or whispering detected (Strike 2 of 2). Examination terminated.'
      : (message || 'Warning: Continuous mouth / lip movement or whispering detected (Strike 1 of 2). Speaking or whispering is strictly prohibited.');

    set({
      lipMovementCount: newCount,
      activeAlert: alertMessage,
      activeAlertSeverity: isTerminated ? 'critical' : 'warning',
      isTerminated,
      recentViolations: [
        { type: 'lip_movement', message: alertMessage, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  reportFaceMovement: (message) => {
    const { faceMovementCount, recentViolations } = get();
    const newMovementCount = faceMovementCount + 1;
    const isTerminated = newMovementCount > 1;

    let alertMessage: string;
    if (isTerminated) {
      alertMessage = 'Disqualification: Second instance of face displacement detected (Strike 2 of 2). Examination terminated.';
    } else {
      alertMessage = message || 'Warning: Face moved away from camera center (Strike 1 of 2). Please keep your face centered inside the frame.';
    }

    set({
      faceMovementCount: newMovementCount,
      activeAlert: alertMessage,
      activeAlertSeverity: isTerminated ? 'critical' : 'warning',
      isTerminated,
      recentViolations: [
        { type: 'looking_away', message: alertMessage, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  terminateImmediately: (reason, type = 'multiple_faces') => {
    const { recentViolations, lipMovementCount, faceAbsenceCount, faceMovementCount } = get();
    set({
      isTerminated: true,
      activeAlert: reason,
      activeAlertSeverity: 'critical',
      lipMovementCount: type === 'lip_movement' ? Math.max(lipMovementCount, 2) : lipMovementCount,
      faceAbsenceCount: type === 'no_face' ? Math.max(faceAbsenceCount, 2) : faceAbsenceCount,
      faceMovementCount: type === 'looking_away' ? Math.max(faceMovementCount, 2) : faceMovementCount,
      recentViolations: [
        { type, message: reason, timestamp: new Date().toLocaleTimeString() },
        ...recentViolations.slice(0, 9),
      ],
    });
  },

  clearActiveAlert: () => set({ activeAlert: null, activeAlertSeverity: undefined }),

  resetProctor: () =>
    set({
      isCameraActive: false,
      isFaceCalibrated: false,
      referenceFaceSnapshot: null,
      violationsCount: 0,
      faceAbsenceCount: 0,
      lipMovementCount: 0,
      faceMovementCount: 0,
      activeAlert: null,
      activeAlertSeverity: undefined,
      recentViolations: [],
      isTerminated: false,
    }),
}));
