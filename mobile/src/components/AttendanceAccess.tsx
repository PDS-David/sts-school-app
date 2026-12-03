import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import api from '../api/client';
import { useAuth } from '../api/AuthContext';
import {
  ATTENDANCE_ACCESS_LOADING, attendanceClassesFrom, canTakeAttendance,
  type AttendanceAccessState,
} from '../utils/attendanceAccess';

interface AttendanceAccessValue { state: AttendanceAccessState; canTakeAttendance: boolean; refresh: () => void }

const Ctx = createContext<AttendanceAccessValue>({ state: ATTENDANCE_ACCESS_LOADING, canTakeAttendance: false, refresh: () => {} });

/** One lookup shared by the teacher menu and the Attendance route, so they can never disagree. */
export function AttendanceAccessProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<AttendanceAccessState>(ATTENDANCE_ACCESS_LOADING);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick(v => v + 1), []);
  const latest = useRef(0);
  const userId = user?.id;
  const schoolCode = user?.school_code ?? undefined;
  const isTeacher = user?.role === 'teacher';

  useEffect(() => {
    const run = ++latest.current;
    // Every refresh fails closed while current server authority is revalidated. This prevents a
    // revoked assignment (or a transient lookup failure) from leaving an old Attendance route enabled.
    setState(ATTENDANCE_ACCESS_LOADING);
    if (!isTeacher) { setState({ status: 'ready', classes: [] }); return; }
    api.get('/academic/classes', { params: { school_code: schoolCode, scope: 'attendance' } })
      .then(res => { if (run === latest.current) setState({ status: 'ready', classes: attendanceClassesFrom(res.data) }); })
      .catch(() => { if (run === latest.current) setState({ status: 'error', classes: [] }); });
  }, [userId, schoolCode, isTeacher, tick]);

  // Revalidate on foreground: assignment approvals/revocations may happen while the app is backgrounded.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active' && isTeacher) refresh();
    });
    return () => subscription.remove();
  }, [isTeacher, refresh]);

  const value = useMemo(() => ({ state, canTakeAttendance: canTakeAttendance(state), refresh }), [state, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAttendanceAccess = () => useContext(Ctx);
