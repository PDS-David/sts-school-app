import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, ScrollView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import api from '../api/client';
import { useAdminSchool } from '../api/AdminSchoolContext';

import { teacherAccountCreatedMessage } from '../api/pinForms';
import { isPinRole } from '../api/authPhase';
import { Loader, Empty, Btn, Input, Badge, Card, SectionHeader } from '../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../theme';
import { PageContainer, useIsWide } from '../components/layout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorBoundary } from '../components/ErrorBoundary';

interface User {
  teacher_assignments?: Array<{ id: string; class_name: string; role: string; subject_id: number | null; status: string; review_note?: string | null }>;
  id: string; username: string; full_name: string; role: string;
  school_code: string; assigned_class: string; is_active: boolean;
  access_expires_at: string | null;
  assigned_subject_ids?: number[];
  assigned_class_names?: string[];
  assigned_class_subjects?: Array<{ class_name: string; subject_id: number }>;
  // Now selected by GET /admin/users (Part 4 audit fix) — previously absent,
  // which made every Edit-User save silently blank the target's phone
  // number (see openEdit/handleSave below for the actual fix).
  phone?: string | null;
  // Task C: true when the account was created under the activation-code
  // flow and hasn't been activated yet (no password set). Used to show
  // "Reissue Activation Code" instead of "Reset Password" for that account.
  pending_activation?: boolean;
  // Set for accounts created via POST /auth/self-register — has a real
  // password already, but still needs an admin's one-time approval before
  // it gets real access (see the "Approve Access" action below).
  pending_admin_review?: boolean;
  revocation_reason?: string | null;
}

// 'finance_admin' deliberately excluded from SCHOOL_ROLES/EXPIRY_ROLES below,
// same as 'admin' — it has no school of its own (manages fee items/invoices
// across both schools via the switcher) and no access-expiry window.
const ROLES = ['teacher','parent','student','admin','finance_admin'];
const EXPIRY_ROLES = ['teacher', 'parent'];
const SCHOOL_ROLES = ['teacher', 'parent', 'student'];

function formatExpiry(iso: string | null): string {
  if (!iso) return 'No expiry';
  const d = new Date(iso);
  const expired = d.getTime() <= Date.now();
  return `${expired ? 'Expired' : 'Expires'} ${d.toLocaleDateString()}`;
}

// YYYY-MM-DD, built from local date parts (not toISOString) so the date
// shown/stored matches the day the admin actually tapped, regardless of
// timezone offset.
function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Login names are generated from the selected class/subject option.
function classTeacherUsername(className: string): string {
  const normalized = className.toLowerCase().replace(/[^a-z0-9]/g, '');
  const primaryMatch = normalized.match(/^(?:primary|pry)([1-6])$/);
  return primaryMatch ? `pry${primaryMatch[1]}` : normalized;
}

function subjectTeacherUsername(subjectName: string): string {
  return subjectName.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isTeacherClass(className: string): boolean {
  return /^(primary|pry) [1-6]$|^primary[1-6]$|^pry[1-6]$|^jss ?[1-3]$|^ss ?[1-3]$/i.test(className.trim());
}


function teacherAllocationChanged(
  current: User,
  next: {
    role: string;
    assigned_class: string;
    assigned_class_names: string[];
    assigned_subject_ids: number[];
    assigned_class_subjects: Array<{ class_name: string; subject_id: number }>;
  },
): boolean {
  if (next.role !== 'teacher') return false;
  if (current.role !== 'teacher') return true;
  const sorted = <T,>(values: T[], key: (value: T) => string) => values.map(key).sort();
  return (current.assigned_class ?? '') !== next.assigned_class ||
    JSON.stringify(sorted(current.assigned_class_names ?? [], value => value)) !==
      JSON.stringify(sorted(next.assigned_class_names, value => value)) ||
    JSON.stringify(sorted(current.assigned_subject_ids ?? [], value => String(value))) !==
      JSON.stringify(sorted(next.assigned_subject_ids, value => String(value))) ||
    JSON.stringify(sorted(current.assigned_class_subjects ?? [], value => `${value.class_name}:${value.subject_id}`)) !==
      JSON.stringify(sorted(next.assigned_class_subjects, value => `${value.class_name}:${value.subject_id}`));
}

function AdminUsersScreenContent() {
  const isWide = useIsWide();
  const { selectedSchoolCode } = useAdminSchool();
  const [users,   setUsers]   = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [schoolsError, setSchoolsError] = useState('');
  const [schoolsRetry, setSchoolsRetry] = useState(0);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupRetry, setLookupRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [modal,   setModal]   = useState(false);
  // Alert.alert() doesn't reliably render on web via react-native-web —
  // same documented root cause as the Log Out bug ConfirmDialog.tsx was
  // built to fix (see that file's own comment). This screen had SIX
  // Alert.alert() calls, all silently broken on web, including the one
  // showing a freshly-created teacher's generated password — meaning the
  // account saved fine but the admin had no way to see or hand over the
  // password it was created with. Replaced all six with these two pieces
  // of local state driving ConfirmDialog below.
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string; message: string; confirmLabel: string; destructive: boolean; onConfirm: () => void;
  } | null>(null);
  const [editUser,setEditUser]= useState<User | null>(null);
  // Redesign: rows no longer carry 4 tiny action icons each (unreadable,
  // and unworkable once a school has 200+ users on one screen). Tapping a
  // row now opens this — a single sheet listing every action as a labelled
  // row, for that one user. Edit/Deactivate/Reset-Password/Delete all move
  // here instead of being separate icons.
  const [actionsUser, setActionsUser] = useState<User | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [schools, setSchools] = useState<{code:string; name:string}[]>([]);
  const [classesBySchool, setClassesBySchool] = useState<Record<string, {id:number; name:string}[]>>({});
  const [subjectsBySchool, setSubjectsBySchool] = useState<Record<string, {id:number; name:string}[]>>({});
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Form state. full_name and email were removed as user-facing fields —
  // full_name is always derived from username on save (see handleSave).
  const [form, setForm] = useState({
    username: '', role: 'teacher',
    school_code: '', assigned_class: '', phone: '',
    access_expires_at: '', // YYYY-MM-DD, blank = no expiry
    assigned_subject_ids: [] as number[],
    assigned_class_names: [] as string[],
    assigned_class_subjects: [] as Array<{ class_name: string; subject_id: number }>,
    initial_password: '', // teacher only — administrator-issued six-digit PIN
  });

  const fetchUsers = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/admin/users');
      setUsers(data.users ?? []);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error ?? 'Could not load user accounts. Check your connection and retry.');
    } finally { setLoading(false); }
  };
  useEffect(() => { fetchUsers(); }, []);
  useEffect(() => {
    let cancelled = false;
    setSchoolsError('');
    api.get('/academic/schools')
      .then(({ data }) => { if (!cancelled) setSchools(data.schools ?? []); })
      .catch((e: any) => { if (!cancelled) setSchoolsError(e?.response?.data?.error ?? 'Could not load schools. Retry before creating or editing a school-linked account.'); });
    return () => { cancelled = true; };
  }, [schoolsRetry]);

  // Prefetch classes + subjects for the school the administrator is working in.
  // The backend scopes /academic/* to the selected school (x-school-code), so
  // requesting another school returns 403 and would show a false error banner.
  // With no school selected, fall back to every school.
  useEffect(() => {
    const lookupSchools = selectedSchoolCode ? schools.filter(s => s.code === selectedSchoolCode) : schools;
    if (!lookupSchools.length) { setLookupLoading(false); return; }
    let cancelled = false;
    setLookupLoading(true);
    setLookupError('');
    (async () => {
      const classesMap: Record<string, {id:number; name:string}[]> = {};
      const subjectsMap: Record<string, {id:number; name:string}[]> = {};
      const failed: string[] = [];
      await Promise.all(lookupSchools.map(async (s) => {
        try {
          const [{ data: classesData }, { data: subjectsData }] = await Promise.all([
            api.get('/academic/classes', { params: { school_code: s.code } }),
            api.get('/academic/subjects', { params: { school_code: s.code } }),
          ]);
          classesMap[s.code] = classesData.classes ?? [];
          subjectsMap[s.code] = subjectsData.subjects ?? [];
        } catch { failed.push(s.name); }
      }));
      if (cancelled) return;
      setClassesBySchool(classesMap);
      setSubjectsBySchool(subjectsMap);
      if (failed.length) setLookupError(`Could not load class/subject options for: ${failed.join(', ')}.`);
      setLookupLoading(false);
    })();
    return () => { cancelled = true; };
  }, [schools, lookupRetry, selectedSchoolCode]);

  const availableClasses = (classesBySchool[form.school_code] ?? []).filter(c => isTeacherClass(c.name));
  const availableSubjects = subjectsBySchool[form.school_code] ?? [];
  const selectedTeacherClass = availableClasses.find(c => c.name === form.assigned_class);
  const selectedTeacherSubject = availableSubjects.find(s => form.assigned_subject_ids.length === 1 && s.id === form.assigned_subject_ids[0]);
  const selectedTeacherOption = selectedTeacherClass
    ? `class:${selectedTeacherClass.id}`
    : selectedTeacherSubject ? `subject:${selectedTeacherSubject.id}` : '';
  const selectedTeacherDisplayName = selectedTeacherClass?.name ?? selectedTeacherSubject?.name ?? '';

  const filteredUsers = users.filter(u => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (u.full_name ?? '').toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const isNewClassTeacher = !editUser && form.role === 'teacher' && !!form.assigned_class;
  const isClassTeacher = form.role === 'teacher' && !!form.assigned_class;

  const openNew = () => {
    setEditUser(null);
    setForm({
      username: '', role: 'teacher', school_code: selectedSchoolCode ?? '', assigned_class: '',
      phone: '', access_expires_at: '', assigned_subject_ids: [], assigned_class_names: [], assigned_class_subjects: [], initial_password: '',
    });
    setModal(true);
  };

  const openEdit = (u: User) => {
    setEditUser(u);
    setForm({
      username: u.username, role: u.role,
      // Part 4 audit fix: this used to hardcode phone: '' regardless of the
      // user's actual saved phone, and GET /admin/users didn't even return
      // phone at all — so every Edit-User save round-tripped an empty
      // string back through PUT /admin/users/:id's `phone=COALESCE($6,phone)`,
      // which silently overwrote (blanked) the real phone number on every
      // single edit, for every role, regardless of what field the admin
      // actually meant to change. Now correctly seeded from the fetched value.
      school_code: u.school_code ?? '', assigned_class: u.assigned_class ?? '', phone: u.phone ?? '',
      access_expires_at: u.access_expires_at ? u.access_expires_at.slice(0, 10) : '',
      assigned_subject_ids: u.assigned_subject_ids ?? [], assigned_class_names: u.assigned_class_names ?? [],
      assigned_class_subjects: u.assigned_class_subjects ?? (u.assigned_class_names ?? []).flatMap(class_name => (u.assigned_subject_ids ?? []).map(subject_id => ({ class_name, subject_id }))), initial_password: '',
    });
    setModal(true);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!editUser && form.role === 'teacher' && !form.username.trim()) {
      setInfoDialog({ title: 'Teacher username required', message: 'Choose a class or subject from the teacher username dropdown.' });
      return;
    }
    if (!editUser && form.role === 'teacher' && !/^\d{6}$/.test(form.initial_password)) {
      setInfoDialog({ title: 'Invalid teacher PIN', message: 'Enter exactly six digits for the teacher PIN.' });
      return;
    }
    if (!editUser && form.role !== 'teacher' && !form.username.trim()) {
      setInfoDialog({ title: 'Username required', message: 'Enter a username for this account.' });
      return;
    }
    if (SCHOOL_ROLES.includes(form.role) && !form.school_code) {
      setInfoDialog({ title: 'School required', message: 'Select a school for this account.' });
      return;
    }
    const phoneDigits = form.phone.trim().replace(/\D/g, '');
    if (form.phone.trim() && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
      setInfoDialog({ title: 'Invalid phone number', message: 'Enter a phone number containing 10 to 15 digits, or leave the field blank.' });
      return;
    }
    if (form.role === 'teacher' && form.school_code && (lookupLoading || !classesBySchool[form.school_code] || !subjectsBySchool[form.school_code])) {
      setInfoDialog({ title: 'School options unavailable', message: 'Wait for this school’s class and subject options to load, or retry the lookup before saving a teacher account.' });
      return;
    }
    // access_expires_at only applies to teacher/parent roles. An empty string
    // means "no expiry" — for edits that has to be sent explicitly (clear_expiry)
    // since the backend otherwise leaves an existing expiry untouched.
    const showsExpiry = EXPIRY_ROLES.includes(form.role);
    // The selected class/subject name is also the teacher's display name.
    const payload: any = {
      ...form,
      // Preserve the real person's name when editing an existing account.
      full_name: editUser
        ? editUser.full_name
        : form.role === 'teacher'
          ? (selectedTeacherDisplayName || form.username)
          : form.username,
    };
    // Routine profile edits must not re-sync unchanged allocations. Send the
    // complete allocation only when the administrator deliberately changes it.
    const allocationChanged = !!editUser && teacherAllocationChanged(editUser, form);
    if (editUser && !allocationChanged) {
      delete payload.assigned_class;
      delete payload.assigned_class_names;
      delete payload.assigned_subject_ids;
      delete payload.assigned_class_subjects;
    }
    // The form keeps these as strings, but an empty value means "none"
    // instead of '' so the server never stores an empty string for them.
    // finance_admin belongs to no school: never send the school selected in the switcher.
    payload.school_code = form.role === 'finance_admin' ? null : (form.school_code || null);
    if (!editUser || allocationChanged) {
      payload.assigned_class = form.assigned_class || null;
      payload.assigned_class_names = form.assigned_class_names;
      payload.assigned_subject_ids = form.assigned_subject_ids;
      payload.assigned_class_subjects = form.assigned_class_subjects;
    }
    if (!showsExpiry || !form.access_expires_at) {
      delete payload.access_expires_at;
      if (editUser && showsExpiry) payload.clear_expiry = true;
    }
    setSaving(true);
    try {
      if (editUser) {
        await api.put(`/admin/users/${editUser.id}`, payload);
        setModal(false);
        fetchUsers();
      } else {
        const { data } = await api.post('/admin/users', payload);
        setModal(false);
        fetchUsers();
        if (form.role === 'teacher') {
          // Admin set this password directly (see handleSave's validation
          // above and admin.ts POST /users) — no activation code involved
          // for this role. Username comes from the actual server response,
          // not form.username — for a class teacher, form.username was
          // never shown/typed (it's hidden and hard-coded server-side from
          // the assigned class), so echoing the request's own value would
          // show blank/stale text instead of the real created username.
          setInfoDialog({
            title: 'Teacher Account Created',
            message: teacherAccountCreatedMessage(data?.user?.username, form.initial_password),
          });
        } else {
          // Task C: account creation no longer generates a temp password —
          // admin shares this one-time activation code instead, and the
          // account owner sets their own password via the "Activate your
          // account" link on the login screen.
          const activationCode = data?.user?.activation_code;
          setInfoDialog({
            title: 'User Created',
            message: `Username: ${form.username}\nActivation code: ${activationCode}\n\nShare these with them. They'll use "Activate your account" on the login screen to set their own password.`,
          });
        }
      }
    } catch (e: any) {
      setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (u: User) => {
    try {
      await api.put(`/admin/users/${u.id}`, { is_active: !u.is_active });
      fetchUsers();
    } catch (e: any) {
      setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not update this user' });
    }
  };

  const handleResetPw = (u: User) => {
    setConfirmDialog({
      title: u.role === 'teacher' ? 'Reset Teacher PIN' : isPinRole(u.role) ? 'Reset PIN' : 'Reset Password',
      message: u.role === 'teacher' ? `Reset the six-digit PIN for ${u.username}? A new numeric code will be generated and shown to you once. Their current PIN stops working and they are signed out on every device.` : isPinRole(u.role) ? `Reset the PIN for ${u.username}? A temporary six-digit PIN will be generated and shown to you once. Their current PIN stops working and they are signed out on every device.` : `Reset password for ${u.username}? A new temporary password will be generated.`,
      confirmLabel: 'Reset',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const { data } = await api.post(`/admin/users/${u.id}/reset-password`, {});
          setInfoDialog({
            title: u.role === 'teacher' ? 'Teacher PIN Reset' : isPinRole(u.role) ? 'PIN Reset' : 'Password Reset',
            message: u.role === 'teacher' ? `Six-digit teacher PIN: ${data?.temporary_pin ?? data?.temporary_password}\n\nShare this privately. The teacher signs in using the PIN field and this six-digit PIN.` : isPinRole(u.role) ? `Temporary six-digit PIN: ${data?.temporary_pin ?? data?.temporary_password}\n\nShare this with them privately. They sign in with it straight away. It works as a normal PIN, and they can change it any time from Change PIN (students and parents: Profile).` : `New password: ${data?.temporary_password}\n\nShare this with them privately. They can sign in with it straight away and change it later from More → Change Password.`,
          });
        } catch (e: any) {
          setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not reset sign-in details.' });
        }
      },
    });
  };

  // Task C: for an account still pending activation, this replaces Reset
  // Password — there's no password to reset yet, only a lost/expired
  // activation code to reissue.
  const handleReissueCode = (u: User) => {
    setConfirmDialog({
      title: 'Reissue Activation Code',
      message: `Generate a new activation code for ${u.username}? The old code will stop working.`,
      confirmLabel: 'Reissue',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const { data } = await api.post(`/admin/users/${u.id}/reissue-activation-code`, {});
          setInfoDialog({
            title: 'Activation Code Reissued',
            message: `New activation code: ${data?.activation_code}\n\nShare this with them along with their username. They'll use "Activate your account" on the login screen.`,
          });
        } catch (e: any) {
          setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not reissue activation code' });
        }
      },
    });
  };

  // For a self-registered account (POST /auth/self-register) — already has
  // its own real password, just needs this one-time review lifted. Suggests
  // checking/setting class or subject assignment first via Edit Details,
  // since approving alone doesn't assign either.
  const handleApprove = (u: User) => {
    setConfirmDialog({
      title: 'Approve Access',
      message: `Approve ${u.username}'s account? Make sure their class/subjects are set correctly first (Edit Details) — approving only lifts the review flag, it doesn't assign anything.`,
      confirmLabel: 'Approve',
      destructive: false,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await api.post(`/admin/users/${u.id}/approve`, {});
          fetchUsers();
        } catch (e: any) {
          setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not approve this user' });
        }
      },
    });
  };



  const handleApproveTeacherAssignment = (u: User, assignment: NonNullable<User['teacher_assignments']>[number]) => {
    setConfirmDialog({
      title: 'Approve Teacher Class Access',
      message: `Approve ${u.username} for ${assignment.class_name}${assignment.subject_id ? ` (subject ID ${assignment.subject_id})` : ''}? This grants access to this exact allocation.`,
      confirmLabel: 'Approve Assignment',
      destructive: false,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await api.post(`/admin/users/${u.id}/assignments/${assignment.id}/approve`, {});
          setInfoDialog({ title: 'Assignment Approved', message: `${assignment.class_name} is now an approved teacher assignment.` });
          fetchUsers();
        } catch (e: any) {
          setInfoDialog({ title: 'Approval Failed', message: e?.response?.data?.error ?? 'Could not approve this teacher assignment.' });
        }
      },
    });
  };

  // Re-open a rejected teacher registration for a fresh decision. This does
  // not approve the account or change its pending class/subject requests.
  const handleRestoreRejectedTeacher = (u: User) => {
    setConfirmDialog({
      title: 'Restore to Review',
      message: `Restore ${u.username} to the administrator review queue? The account will remain pending review. The teacher may sign in to see the pending-review screen, but teacher dashboard and class access remain unavailable until a fresh allocation and approval are completed. Existing requested classes and subjects will be preserved.`,
      confirmLabel: 'Restore to Review',
      destructive: false,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await api.post(`/admin/users/${u.id}/restore-registration`, {});
          setInfoDialog({
            title: 'Restored to Review',
            message: `${u.username} is back in the teacher review queue. Sign-in remains limited to the pending-review experience; no teacher dashboard or class access has been granted. Review the existing allocation request and make a fresh decision.`,
          });
          fetchUsers();
        } catch (e: any) {
          setInfoDialog({ title: 'Not restored', message: e?.response?.data?.error ?? 'Could not restore this teacher registration.' });
        }
      },
    });
  };

  // Rejects a pending registration without deleting anything (account is deactivated, can be reactivated).
  // The administrator must type a reason; the server enforces this too.
  const [rejectTarget, setRejectTarget] = useState<User | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const handleReject = (u: User) => { setRejectReason(''); setRejectTarget(u); };
  const submitReject = async () => {
    if (!rejectTarget || rejectReason.trim().length < 3) return;
    setRejecting(true);
    try {
      await api.post(`/admin/users/${rejectTarget.id}/reject`, { reason: rejectReason.trim() });
      setRejectTarget(null);
      fetchUsers();
    } catch (e: any) {
      setRejectTarget(null);
      setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not reject this registration' });
    } finally {
      setRejecting(false);
    }
  };

  const handleDelete = (u: User) => {
    setConfirmDialog({
      title: 'Delete User',
      message: `Delete ${u.username}? This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await api.delete(`/admin/users/${u.id}`);
          fetchUsers();
        } catch (e: any) {
          // Most commonly hit for a teacher who has already entered scores/
          // attendance — the backend blocks the delete to keep that history
          // attributable and returns a clear message; surface it here rather
          // than letting the promise reject silently.
          setInfoDialog({ title: 'Error', message: e?.response?.data?.error ?? 'Could not delete this user' });
        }
      },
    });
  };

  if (loading && users.length === 0) return <Loader />;
  if (loadError && users.length === 0) return (
    <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
      <Empty message={loadError} />
      <Btn label='Retry loading users' variant='outline' onPress={() => fetchUsers()} />
    </View>
  );

  return (
    <View style={styles.container}>
      <PageContainer style={{ padding: Spacing.sm, paddingBottom: 0 }}>
        {!!loadError && <View style={{ marginBottom: Spacing.xs }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{loadError}</Text><Btn label='Retry user list' variant='outline' onPress={() => fetchUsers()} /></View>}
        {!!schoolsError && <View style={{ marginBottom: Spacing.xs }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{schoolsError}</Text><Btn label='Retry schools' variant='outline' onPress={() => setSchoolsRetry(v => v + 1)} /></View>}
        {!!lookupError && <View style={{ marginBottom: Spacing.xs }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{lookupError}</Text><Btn label='Retry class/subject options' variant='outline' onPress={() => setLookupRetry(v => v + 1)} /></View>}
        <TouchableOpacity style={styles.addBtn} onPress={openNew} accessibilityRole="button" accessibilityLabel="Add user">
          <Ionicons name="person-add" size={20} color={Colors.white} />
          <Text style={styles.addBtnText}>Add User</Text>
        </TouchableOpacity>
        <Input
          placeholder="Search name or username..."
          value={search}
          onChangeText={setSearch}
          style={{ marginTop: Spacing.sm, marginBottom: 0 }}
          accessibilityLabel="Search users by name or username"
        />
        <View style={styles.roleFilterRow}>
          {['all', ...ROLES].map(r => (
            <TouchableOpacity
              key={r}
              onPress={() => setRoleFilter(r)}
              style={[styles.roleChip, roleFilter === r && styles.roleChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Filter users by ${r === 'all' ? 'all roles' : r}`}
              accessibilityState={{ selected: roleFilter === r }}
            >
              <Text style={[styles.roleChipText, roleFilter === r && styles.roleChipTextActive]}>
                {r === 'all' ? 'All' : r}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </PageContainer>

      <FlatList
        data={filteredUsers}
        keyExtractor={u => u.id}
        // Android defaults this to true (iOS defaults to false) — known to
        // miscalculate clip bounds for elevated/shadowed views like Card
        // (elevation: 2), producing an oversized, mostly-blank row with real
        // content squeezed into a small visible sliver. Root cause of the
        // long-standing AdminUsers blank-row bug that the width:100% fix
        // (see PageContainer usage below) only partly addressed.
        removeClippedSubviews={false}
        ListEmptyComponent={<Empty message={users.length === 0 ? 'No users yet' : 'No users match your search/filter'} />}
        contentContainerStyle={{ padding: Spacing.sm, ...(isWide ? { alignItems: 'center' as const } : null) }}
        renderItem={({ item: u }) => (
          <PageContainer style={{ width: '100%' }}>
          <ErrorBoundary fallbackLabel={`Couldn't display user "${u.username ?? u.id}"`}>
          <TouchableOpacity onPress={() => setActionsUser(u)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Open actions for ${u.full_name || u.username}`}>
          <Card style={styles.userCard}>
            <View style={styles.userRow}>
              <View style={styles.userInfo}>
                <Text style={styles.userName}>{u.full_name || u.username}</Text>
                <Text style={styles.userMeta}>@{u.username}  ·  {u.school_code ?? 'All'}</Text>
                <View style={{ flexDirection: 'row', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                  <Badge label={u.role} color={Colors.roleBadge[u.role as keyof typeof Colors.roleBadge] ?? Colors.primary} />
                  {!u.is_active && <Badge label={u.pending_admin_review ? 'REJECTED' : 'INACTIVE'} color={Colors.error} />}
                  {u.pending_activation && <Badge label="PENDING ACTIVATION" color={Colors.warning} />}
                  {u.pending_admin_review && u.is_active && <Badge label="AWAITING REVIEW" color={Colors.accent} />}
                  {u.assigned_class && <Badge label={u.assigned_class} color={Colors.textSub} />}
                  {EXPIRY_ROLES.includes(u.role) && (
                    <Badge
                      label={formatExpiry(u.access_expires_at)}
                      color={u.access_expires_at && new Date(u.access_expires_at).getTime() <= Date.now() ? Colors.error : Colors.textSub}
                    />
                  )}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={Colors.textSub} />
            </View>
          </Card>
          </TouchableOpacity>
          </ErrorBoundary>
          </PageContainer>
        )}
      />

      {/* Actions sheet — opened by tapping a row. Replaces the old 4-icon
          row: select a user first (tap), then select the action (tap a
          labelled row here), rather than parsing tiny icons at a glance —
          the labels also make clear which action actually applies (e.g.
          "Reissue Activation Code" instead of "Reset Password" for an
          account that has no password yet to reset). */}
      <Modal visible={!!actionsUser} animationType="fade" transparent onRequestClose={() => setActionsUser(null)}>
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setActionsUser(null)}>
          <TouchableOpacity activeOpacity={1} style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetName}>{actionsUser?.full_name || actionsUser?.username}</Text>
            <Text style={styles.sheetMeta}>@{actionsUser?.username} · {actionsUser?.role}</Text>
            {!!actionsUser?.revocation_reason && (
              <Text style={styles.sheetMeta}>Recorded reason: {actionsUser.revocation_reason}</Text>
            )}

            {actionsUser?.pending_admin_review && actionsUser?.is_active && actionsUser?.role !== 'teacher' && (
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => { const u = actionsUser!; setActionsUser(null); handleApprove(u); }}
              >
                <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
                <Text style={[styles.sheetRowText, { color: Colors.success }]}>Approve Access</Text>
              </TouchableOpacity>
            )}
            {actionsUser?.role === 'teacher' && actionsUser?.pending_admin_review && actionsUser?.is_active && (
              <Text style={styles.sheetMeta}>Use Registrations → Review & allocate to make a fresh teacher approval. This account has no teacher dashboard or class access until then.</Text>
            )}
            {actionsUser?.role === 'teacher' && actionsUser?.teacher_assignments?.filter(a => a.status === 'review_required').map(assignment => (
              <TouchableOpacity
                key={assignment.id}
                style={styles.sheetRow}
                onPress={() => { const u = actionsUser!; handleApproveTeacherAssignment(u, assignment); }}
              >
                <Ionicons name="alert-circle" size={20} color={Colors.warning} />
                <Text style={styles.sheetRowText}>Review & approve {assignment.class_name}{assignment.subject_id ? ` · Subject ${assignment.subject_id}` : ''}</Text>
              </TouchableOpacity>
            ))}

            {actionsUser?.pending_admin_review && actionsUser?.is_active && (
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => { const u = actionsUser!; setActionsUser(null); handleReject(u); }}
              >
                <Ionicons name="close-circle" size={20} color={Colors.error} />
                <Text style={[styles.sheetRowText, { color: Colors.error }]}>Reject Registration</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => { const u = actionsUser!; setActionsUser(null); openEdit(u); }}
            >
              <Ionicons name="pencil" size={20} color={Colors.primary} />
              <Text style={styles.sheetRowText}>Edit Details</Text>
            </TouchableOpacity>

            {actionsUser?.role === 'teacher' && actionsUser?.pending_admin_review && !actionsUser?.is_active && (
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => { const u = actionsUser!; setActionsUser(null); handleRestoreRejectedTeacher(u); }}
              >
                <Ionicons name="refresh-circle" size={20} color={Colors.warning} />
                <Text style={styles.sheetRowText}>Restore to Review</Text>
              </TouchableOpacity>
            )}

            {!(actionsUser?.role === 'teacher' && actionsUser?.pending_admin_review && !actionsUser?.is_active) && (
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => { const u = actionsUser!; setActionsUser(null); handleToggle(u); }}
            >
              <Ionicons name={actionsUser?.is_active ? 'pause-circle' : 'play-circle'} size={20} color={Colors.warning} />
              <Text style={styles.sheetRowText}>{actionsUser?.is_active ? 'Deactivate Account' : 'Reactivate Account'}</Text>
            </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                const u = actionsUser!;
                setActionsUser(null);
                u.pending_activation ? handleReissueCode(u) : handleResetPw(u);
              }}
            >
              <Ionicons name={actionsUser?.pending_activation ? 'refresh-circle' : 'key'} size={20} color={Colors.accent} />
              <Text style={styles.sheetRowText}>
                {actionsUser?.pending_activation ? 'Reissue Activation Code' : actionsUser?.role === 'teacher' ? 'Reset Teacher PIN' : 'Reset Password'}
              </Text>
            </TouchableOpacity>

            {actionsUser?.role !== 'admin' && (
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => { const u = actionsUser!; setActionsUser(null); handleDelete(u); }}
              >
                <Ionicons name="trash" size={20} color={Colors.error} />
                <Text style={[styles.sheetRowText, { color: Colors.error }]}>Delete User</Text>
              </TouchableOpacity>
            )}

            <Btn label="Close" onPress={() => setActionsUser(null)} variant="outline" style={{ marginTop: Spacing.md }} />
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Reject registration: reason required */}
      <Modal visible={!!rejectTarget} animationType="fade" transparent onRequestClose={() => setRejectTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: Spacing.lg }}>
          <Card>
            <Text style={{ fontSize: Fonts.sizes.lg, fontWeight: '700', marginBottom: Spacing.sm }}>Reject Registration</Text>
            <Text style={{ color: Colors.textSub, marginBottom: Spacing.sm }}>
              {rejectTarget?.username} will not be able to sign in. Nothing is deleted. Give a reason:
            </Text>
            <Input value={rejectReason} onChangeText={(v) => setRejectReason(v.slice(0, 300))} placeholder="Reason (required)" multiline numberOfLines={3} />
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <Btn label="Cancel" onPress={() => setRejectTarget(null)} variant="outline" style={{ flex: 1 }} />
              <Btn label="Reject" onPress={submitReject} loading={rejecting} disabled={rejectReason.trim().length < 3} style={{ flex: 1 }} />
            </View>
          </Card>
        </View>
      </Modal>

      {/* Add/Edit Modal */}
      <Modal visible={modal} animationType="slide" onRequestClose={() => setModal(false)}>
        <ScrollView style={styles.modalWrapOuter} contentContainerStyle={styles.modalWrap} keyboardShouldPersistTaps="handled">
          <SectionHeader title={editUser ? 'Edit User' : 'New User'} />
          {!!schoolsError && <View style={{ marginBottom: Spacing.sm }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{schoolsError}</Text><Btn label='Retry schools' variant='outline' onPress={() => setSchoolsRetry(v => v + 1)} /></View>}
          {!!lookupLoading && <Text style={styles.expiryHint}>Loading class and subject options…</Text>}
          {!!lookupError && <View style={{ marginBottom: Spacing.sm }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{lookupError}</Text><Btn label='Retry class/subject options' variant='outline' onPress={() => setLookupRetry(v => v + 1)} /></View>}
          {!editUser && form.role === 'teacher' && (
            <>
              <Text style={styles.filterLabel}>Teacher Username</Text>
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={selectedTeacherOption}
                  onValueChange={(value) => {
                    if (value.startsWith('class:')) {
                      const id = Number(value.slice(6));
                      const selected = availableClasses.find(c => c.id === id);
                      setForm(f => ({
                        ...f,
                        username: selected ? classTeacherUsername(selected.name) : '',
                        assigned_class: selected?.name ?? '',
                        assigned_subject_ids: [],
                        assigned_class_names: [],
                        assigned_class_subjects: [],
                      }));
                    } else if (value.startsWith('subject:')) {
                      const id = Number(value.slice(8));
                      const selected = availableSubjects.find(s => s.id === id);
                      setForm(f => ({
                        ...f,
                        username: selected ? subjectTeacherUsername(selected.name) : '',
                        assigned_class: '',
                        assigned_subject_ids: selected ? [selected.id] : [],
                        assigned_class_names: [],
                        assigned_class_subjects: [],
                      }));
                    } else {
                      setForm(f => ({ ...f, username: '', assigned_class: '', assigned_subject_ids: [], assigned_class_names: [], assigned_class_subjects: [] }));
                    }
                  }}
                >
                  <Picker.Item label="Select a class or subject..." value="" />
                  <Picker.Item label="— CLASS TEACHERS —" value="__classes" enabled={false} />
                  {availableClasses.map(c => (
                    <Picker.Item
                      key={`class-${c.id}`}
                      label={`${c.name}  ·  ${classTeacherUsername(c.name)}`}
                      value={`class:${c.id}`}
                    />
                  ))}
                  <Picker.Item label="— SUBJECT TEACHERS —" value="__subjects" enabled={false} />
                  {availableSubjects.map(s => (
                    <Picker.Item
                      key={`subject-${s.id}`}
                      label={`${s.name}  ·  ${subjectTeacherUsername(s.name)}`}
                      value={`subject:${s.id}`}
                    />
                  ))}
                </Picker>
              </View>
              <Text style={styles.expiryHint}>Choose the class or subject name. Its matching username is filled in automatically.</Text>
              {form.assigned_subject_ids.length > 0 && (
                <Text style={styles.expiryHint}>Choose the class/subject combinations this teacher is authorised to teach below.</Text>
              )}
            </>
          )}
          {!editUser && form.role !== 'teacher' && (
            <Input label="Username" value={form.username} onChangeText={v => setForm(f => ({ ...f, username: v }))} autoCapitalize="none" />
          )}
          <Input label="Phone"          value={form.phone}          onChangeText={v => setForm(f => ({ ...f, phone: v }))}         keyboardType="phone-pad" />

          {SCHOOL_ROLES.includes(form.role) && (
            <>
              <Text style={styles.filterLabel}>School</Text>
              {selectedSchoolCode ? (
                <View style={styles.pickerWrap}>
                  <Text style={styles.userMeta}>{schools.find(s => s.code === form.school_code)?.name ?? form.school_code}</Text>
                </View>
              ) : (
                <View style={styles.pickerWrap}>
                  <Picker selectedValue={form.school_code} onValueChange={v => setForm(f => ({ ...f, school_code: v }))}>
                    <Picker.Item label="Select a school..." value="" />
                    {schools.map(s => <Picker.Item key={s.code} label={s.name} value={s.code} />)}
                  </Picker>
                </View>
              )}
            </>
          )}

          {editUser && form.role === 'teacher' && (
            <View style={{ marginTop: Spacing.sm }}>
              <Text style={styles.filterLabel}>Primary class for this class teacher</Text>
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={availableClasses.find(c => c.name === form.assigned_class)?.id.toString() ?? ''}
                  onValueChange={value => {
                    const selected = availableClasses.find(c => c.id === Number(value));
                    setForm(f => {
                      const wasClassTeacher = !!f.assigned_class;
                      if (selected) {
                        // Becoming (or staying) a class teacher: subject-only grants do not
                        // apply, and classes that were only taught as a subject teacher are
                        // not inherited as extra owned classes.
                        return {
                          ...f,
                          assigned_class: selected.name,
                          assigned_class_names: wasClassTeacher
                            ? f.assigned_class_names.filter(name => name !== selected.name)
                            : [],
                          assigned_subject_ids: [],
                          assigned_class_subjects: [],
                        };
                      }
                      // Clearing the primary class: the extra classes belonged to the class
                      // teacher role and are hidden once it is cleared, so do not send them.
                      return {
                        ...f,
                        assigned_class: '',
                        assigned_class_names: wasClassTeacher ? [] : f.assigned_class_names,
                      };
                    });
                  }}
                >
                  <Picker.Item label="No primary class — unassigned" value="" />
                  {availableClasses.map(c => (
                    <Picker.Item key={c.id} label={c.name} value={String(c.id)} />
                  ))}
                </Picker>
              </View>
              <Text style={styles.expiryHint}>
                Select the main class first. You can then select the teacher's other class or classes below.
              </Text>
            </View>
          )}

          {!editUser && form.role === 'teacher' && (
            <Input
              label="Six-digit teacher PIN"
              value={form.initial_password}
              onChangeText={v => setForm(f => ({ ...f, initial_password: v.replace(/\D/g, '').slice(0, 6) }))}
              keyboardType="numeric"
              autoCapitalize="none"
              secureTextEntry
            />
          )}

          {form.role === 'teacher' && (
            <>
              {isNewClassTeacher && (
                <Text style={styles.expiryHint}>
                  Class teacher account for {form.assigned_class}. The class username is fixed by the dropdown selection.
                </Text>
              )}

              {isClassTeacher && (
                <View style={{ marginTop: Spacing.sm }}>
                  <Text style={styles.filterLabel}>Additional classes requiring class-teacher review</Text>
                  {availableClasses.filter(c => c.name !== form.assigned_class).map(c => {
                    const selected = form.assigned_class_names.includes(c.name);
                    return (
                      <TouchableOpacity key={c.id} onPress={() => setForm(f => ({
                        ...f,
                        assigned_class_names: selected
                          ? f.assigned_class_names.filter(name => name !== c.name)
                          : [...f.assigned_class_names, c.name],
                      }))} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                        <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={20} color={selected ? Colors.primary : Colors.textSub} />
                        <Text style={{ marginLeft: 10, color: Colors.text }}>{c.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  <Text style={styles.expiryHint}>Additional classes selected here are administrator allocations. They become active for an approved teacher when you save; removing a class withdraws its access.</Text>
                </View>
              )}
              {!form.assigned_class && (
                <View style={{ marginTop: Spacing.sm }}>
                  <Text style={styles.filterLabel}>Subject permissions by class</Text>
                  <Text style={styles.expiryHint}>Tick only the subjects this teacher is responsible for in each class. A subject selected in one class does not grant access in another.</Text>
                  {availableClasses.map(c => (
                    <View key={c.id} style={{ marginTop: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md }}>
                      <Text style={{ color: Colors.text, fontWeight: '700', marginBottom: 6 }}>{c.name}</Text>
                      <View style={styles.chipRow}>
                        {availableSubjects.map(sub => {
                          const selected = form.assigned_class_subjects.some(g => g.class_name === c.name && g.subject_id === sub.id);
                          return (
                            <TouchableOpacity key={sub.id} onPress={() => setForm(f => {
                              const exists = f.assigned_class_subjects.some(g => g.class_name === c.name && g.subject_id === sub.id);
                              const grants = exists
                                ? f.assigned_class_subjects.filter(g => !(g.class_name === c.name && g.subject_id === sub.id))
                                : [...f.assigned_class_subjects, { class_name: c.name, subject_id: sub.id }];
                              return {
                                ...f,
                                assigned_class_subjects: grants,
                                assigned_class_names: [...new Set(grants.map(g => g.class_name))],
                                assigned_subject_ids: [...new Set(grants.map(g => g.subject_id))],
                              };
                            })} style={[styles.chip, selected && styles.chipSelected]}>
                              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{sub.name}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              )}


            </>
          )}

          <Text style={styles.filterLabel}>Role</Text>
          <View style={styles.pickerWrap}>
            <Picker selectedValue={form.role} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
              {ROLES.map(r => <Picker.Item key={r} label={r} value={r} />)}
            </Picker>
          </View>
          {EXPIRY_ROLES.includes(form.role) && (
            <>
              <Text style={styles.filterLabel}>Access Expires On</Text>
              <TouchableOpacity
                style={styles.pickerWrap}
                onPress={() => {
                  if (form.access_expires_at) {
                    // Second tap when a date is already set clears it back
                    // to "no expiry" rather than reopening the picker.
                    setForm(f => ({ ...f, access_expires_at: '' }));
                  } else {
                    setShowDatePicker(true);
                  }
                }}
              >
                <Text style={styles.dateButtonText}>
                  {form.access_expires_at
                    ? new Date(form.access_expires_at + 'T00:00:00').toLocaleDateString()
                    : 'No expiry — tap to set a date'}
                </Text>
              </TouchableOpacity>
              {showDatePicker && (
                <DateTimePicker
                  value={form.access_expires_at ? new Date(form.access_expires_at + 'T00:00:00') : new Date()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  minimumDate={new Date()}
                  onChange={(event, selectedDate) => {
                    setShowDatePicker(false);
                    if (event.type === 'set' && selectedDate) {
                      setForm(f => ({ ...f, access_expires_at: toDateString(selectedDate) }));
                    }
                  }}
                />
              )}
              <Text style={styles.expiryHint}>
                After this date the account auto-locks and can only be reactivated by an admin (tap the date again to clear it for indefinite access).
              </Text>
            </>
          )}
          <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md }}>
            <Btn label="Cancel" onPress={() => setModal(false)} variant="outline" style={{ flex: 1 }} />
            <Btn label={saving ? 'Saving…' : 'Save'} onPress={handleSave} loading={saving} disabled={saving || (form.role === 'teacher' && !!form.school_code && (lookupLoading || !classesBySchool[form.school_code] || !subjectsBySchool[form.school_code]))} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>

      <ConfirmDialog
        visible={!!infoDialog}
        title={infoDialog?.title ?? ''}
        message={infoDialog?.message ?? ''}
        hideCancel
        onConfirm={() => setInfoDialog(null)}
        onCancel={() => setInfoDialog(null)}
      />
      <ConfirmDialog
        visible={!!confirmDialog}
        title={confirmDialog?.title ?? ''}
        message={confirmDialog?.message ?? ''}
        confirmLabel={confirmDialog?.confirmLabel}
        destructive={confirmDialog?.destructive}
        onConfirm={() => confirmDialog?.onConfirm()}
        onCancel={() => setConfirmDialog(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: Colors.background },
  addBtn:      { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 12, paddingHorizontal: Spacing.lg, alignSelf: 'flex-start' },
  addBtnText:  { color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.md },
  userCard:    { marginBottom: 8 },
  userRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userInfo:    { flex: 1 },
  userName:    { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  userMeta:    { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: 2 },
  roleFilterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.sm, marginBottom: Spacing.xs },
  roleChip:    { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.white },
  roleChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  roleChipText: { fontSize: Fonts.sizes.xs, color: Colors.text, fontWeight: '600', textTransform: 'capitalize' },
  roleChipTextActive: { color: Colors.white },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet:       { backgroundColor: Colors.white, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, padding: Spacing.lg, paddingBottom: Spacing.xl },
  sheetName:   { fontSize: Fonts.sizes.lg, fontWeight: '700', color: Colors.text },
  sheetMeta:   { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginBottom: Spacing.md },
  sheetRow:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border },
  sheetRowText:{ fontSize: Fonts.sizes.md, color: Colors.text, fontWeight: '600' },
  modalWrapOuter: { flex: 1, backgroundColor: Colors.background },
  modalWrap:   { padding: Spacing.lg, paddingBottom: Spacing.lg * 3 },
  filterLabel: { fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.textSub, marginBottom: 2 },
  pickerWrap:  { borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.sm, backgroundColor: Colors.white, marginBottom: Spacing.sm },
  expiryHint:  { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: -4, marginBottom: Spacing.sm, fontStyle: 'italic' },
  chipRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.sm },
  chip:        { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.white },
  chipSelected:{ backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText:    { fontSize: Fonts.sizes.xs, color: Colors.text, fontWeight: '600' },
  chipTextSelected: { color: Colors.white },
  chipEmptyHint: { fontSize: Fonts.sizes.xs, color: Colors.textSub, fontStyle: 'italic' },
  dateButtonText: { padding: Spacing.md, fontSize: Fonts.sizes.md, color: Colors.text },
});


// Isolate the entire Users route as well as individual rows. A render-time
// failure in the screen shell, modal or list should be visible and recoverable
// rather than presenting a completely blank navigation page.
export default function AdminUsersScreen() {
  return (
    <ErrorBoundary fallbackLabel="Couldn’t load the Users screen">
      <AdminUsersScreenContent />
    </ErrorBoundary>
  );
}
