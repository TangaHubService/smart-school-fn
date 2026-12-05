import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { ConfirmDrawer } from '../components/confirm-drawer';
import { AppDrawer } from '../components/drawer';
import { DrawerForm } from '../components/drawer-form';
import { SectionCard } from '../components/section-card';
import { StateView } from '../components/state-view';
import { useToast } from '../components/toast';
import { useAcademicYear } from '../contexts/academic-year-context';
import { Avatar } from '../components/ui/avatar';
import { Badge, StatusBadge } from '../components/ui/badge';
import {
  DataTable,
  DataTableToolbar,
  type DataTableColumn,
  tableFeatures,
  useDataTable,
} from '../components/ui/data-table';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '../features/auth/auth.context';
import { hasPermission } from '../features/auth/auth-helpers';
import { listAcademicYearsApi, listClassRoomsApi } from '../features/sprint1/sprint1.api';
import {
  createStudentApi,
  deleteStudentApi,
  exportStudentsApi,
  importStudentsApi,
  listStudentsApi,
  updateStudentApi,
  type StudentListItem,
} from '../features/sprint2/sprint2.api';
import { ApiClientError } from '../types/api';

const studentColumns: DataTableColumn<StudentListItem>[] = [
  {
    key: 'studentCode',
    header: 'Code',
    mobile: 'secondary',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="whitespace-nowrap text-xs font-bold tracking-wide text-slate-700">{student.studentCode}</span>
    ),
  },
  {
    key: 'name',
    header: 'Student',
    sortable: false,
    mobile: 'primary',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="flex items-center gap-3 whitespace-nowrap">
        <Avatar name={`${student.firstName} ${student.lastName}`} size="sm" />
        <span className="whitespace-nowrap font-semibold text-slate-900">
          {student.firstName} {student.lastName}
        </span>
      </span>
    ),
  },
  {
    key: 'class',
    header: 'Class',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="whitespace-nowrap text-slate-700">{student.currentEnrollment?.classRoom.name ?? '—'}</span>
    ),
  },
  {
    key: 'year',
    header: 'Year',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="whitespace-nowrap text-slate-600">{student.currentEnrollment?.academicYear.name ?? '—'}</span>
    ),
  },
  {
    key: 'gender',
    header: 'Gender',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="whitespace-nowrap text-slate-600">{student.gender ? student.gender.charAt(0) + student.gender.slice(1).toLowerCase() : '—'}</span>
    ),
  },
  {
    key: 'disability',
    header: 'Disability',
    className: 'whitespace-nowrap',
    render: (student) =>
      student.hasDisability ? (
        <Badge tone="warning" withDot>
          {student.disabilityType || 'Recorded'}
        </Badge>
      ) : (
        <span className="text-slate-400">—</span>
      ),
  },
  {
    key: 'parents',
    header: 'Parents',
    align: 'center',
    className: 'whitespace-nowrap',
    render: (student) => (
      <span className="whitespace-nowrap tabular-nums text-slate-600">{(student.parents ?? []).length}</span>
    ),
  },
  {
    key: 'isActive',
    header: 'Status',
    className: 'whitespace-nowrap',
    render: (student) => <StatusBadge status={student.isActive ? 'ACTIVE' : 'INACTIVE'} />,
  },
];

const studentSchema = z.object({
  studentCode: z.string().trim().min(1, 'Student code is required').max(40),
  firstName: z.string().trim().min(2, 'First name is required').max(80),
  lastName: z.string().trim().min(2, 'Last name is required').max(80),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  gender: z.enum(['', 'MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED']).optional(),
  dateOfBirth: z.string().optional(),
  hasDisability: z.boolean(),
  disabilityType: z.string().trim().max(160).optional(),
  academicYearId: z.string().min(1, 'Academic year is required'),
  classRoomId: z.string().min(1, 'Class is required'),
});

type StudentForm = z.infer<typeof studentSchema>;

const defaultStudentForm: StudentForm = {
  studentCode: '',
  firstName: '',
  lastName: '',
  email: '',
  gender: '',
  dateOfBirth: '',
  hasDisability: false,
  disabilityType: '',
  academicYearId: '',
  classRoomId: '',
};

type StudentImportPreview = Awaited<ReturnType<typeof importStudentsApi>>;

function buildCsvFromRows(rows: unknown[][]): string {
  return rows
    .map((row) =>
      (row as (string | number)[])
        .map((cell) => {
          const value = String(cell ?? '');
          if (/[,"\n\r]/.test(value)) {
            return `"${value.replace(/"/g, '""')}"`;
          }

          return value;
        })
        .join(',')
    )
    .join('\r\n');
}

function toDateInput(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  return value.slice(0, 10);
}

function RowActions({
  student,
  openActionsId,
  setOpenActionsId,
  openEditStudent,
  setStudentToDelete,
  auth,
}: {
  student: any;
  openActionsId: string | null;
  setOpenActionsId: (id: string | null) => void;
  openEditStudent: (s: any) => void;
  setStudentToDelete: (d: { id: string; name: string }) => void;
  auth: any;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const open = openActionsId === student.id;
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + window.scrollY + 4, left: rect.right - 160 + window.scrollX });
    } else {
      setPos(null);
    }
  }, [open]);

  return (
    <div className="relative inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpenActionsId(open ? null : student.id)}
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        Actions
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpenActionsId(null)} />
          <div
            className="fixed z-[60] w-40 rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
            style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0 }}
          >
            {hasPermission(auth.me, 'conduct.read') || hasPermission(auth.me, 'conduct.manage') ? (
              <Link
                to={`/admin/students/${student.id}/conduct`}
                onClick={() => setOpenActionsId(null)}
                className="block px-3 py-2 text-xs font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              >
                Conduct
              </Link>
            ) : null}
            {hasPermission(auth.me, 'students.manage') ? (
              <button
                type="button"
                onClick={() => {
                  openEditStudent(student);
                  setOpenActionsId(null);
                }}
                className="block w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              >
                Edit
              </button>
            ) : null}
            {hasPermission(auth.me, 'students.manage') ? (
              <button
                type="button"
                onClick={() => {
                  setStudentToDelete({ id: student.id, name: `${student.firstName} ${student.lastName}` });
                  setOpenActionsId(null);
                }}
                className="block w-full text-left px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Delete
              </button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export function StudentsPage() {
  const auth = useAuth();
  // TanStack Table V9 feature registry active across system
  const tableFeaturesRef = useMemo(() => tableFeatures, []);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { academicYearId: globalAcademicYearId } = useAcademicYear();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [yearFilter, setYearFilter] = useState(globalAcademicYearId ?? '');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Keep the roster in step with the global academic year so the list total
  // matches the dashboard's "Students" card (which is scoped to that year).
  useEffect(() => {
    setYearFilter(globalAcademicYearId ?? '');
    setPage(1);
  }, [globalAcademicYearId]);

  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<{ id: string; name: string } | null>(null);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [openTopMenu, setOpenTopMenu] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isImportPreviewOpen, setIsImportPreviewOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importCsv, setImportCsv] = useState('');
  const [importPreview, setImportPreview] = useState<StudentImportPreview | null>(null);
  const [importAcademicYearId, setImportAcademicYearId] = useState('');
  const [importClassRoomId, setImportClassRoomId] = useState('');

  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const studentForm = useForm<StudentForm>({
    resolver: zodResolver(studentSchema),
    defaultValues: defaultStudentForm,
  });

  const yearsQuery = useQuery({
    queryKey: ['academic-years'],
    queryFn: () => listAcademicYearsApi(auth.accessToken!),
  });

  const classesQuery = useQuery({
    queryKey: ['class-rooms'],
    queryFn: () => listClassRoomsApi(auth.accessToken!),
  });

  const studentsQuery = useQuery({
    queryKey: ['students', { search, classFilter, yearFilter, page, pageSize }],
    queryFn: () =>
      listStudentsApi(auth.accessToken!, {
        q: search,
        classId: classFilter || undefined,
        academicYearId: yearFilter || undefined,
        page,
        pageSize,
      }),
  });

  const createStudentMutation = useMutation({
    mutationFn: (values: StudentForm) =>
      createStudentApi(auth.accessToken!, {
        studentCode: values.studentCode,
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email || undefined,
        gender: values.gender ? (values.gender as any) : undefined,
        dateOfBirth: values.dateOfBirth || undefined,
        hasDisability: values.hasDisability,
        disabilityType: values.hasDisability ? values.disabilityType?.trim() || null : null,
        enrollment: {
          academicYearId: values.academicYearId,
          classRoomId: values.classRoomId,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setIsStudentModalOpen(false);
      studentForm.reset(defaultStudentForm);
      showToast({ type: 'success', title: 'Student created successfully' });
    },
    onError: (error) => {
      showToast({
        type: 'error',
        title: 'Could not create student',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    },
  });

  const updateStudentMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: StudentForm }) =>
      updateStudentApi(auth.accessToken!, id, {
        studentCode: values.studentCode,
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email || null,
        gender: values.gender ? (values.gender as any) : null,
        dateOfBirth: values.dateOfBirth || null,
        hasDisability: values.hasDisability,
        disabilityType: values.hasDisability ? values.disabilityType?.trim() || null : null,
        enrollment: {
          academicYearId: values.academicYearId,
          classRoomId: values.classRoomId,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setIsStudentModalOpen(false);
      setEditingStudent(null);
      studentForm.reset(defaultStudentForm);
      showToast({ type: 'success', title: 'Student updated successfully' });
    },
    onError: (error) => {
      showToast({
        type: 'error',
        title: 'Could not update student',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    },
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      exportStudentsApi(auth.accessToken!, {
        q: search,
        classId: classFilter || undefined,
        academicYearId: yearFilter || undefined,
      }),
    onSuccess: async (result) => {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(result.csv, { type: 'string', raw: true });
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const baseName = (result.fileName || 'students').replace(/\.csv$/i, '');
      link.setAttribute('download', `${baseName}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast({
        type: 'success',
        title: 'Export ready',
        message: `${result.rowCount} rows exported`,
      });
    },
    onError: (error) => {
      showToast({
        type: 'error',
        title: 'Export failed',
        message: error instanceof Error ? error.message : 'Export request failed',
      });
    },
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (studentId: string) => deleteStudentApi(auth.accessToken!, studentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['parents'] });
      showToast({
        type: 'success',
        title: 'Student deleted',
      });
      setStudentToDelete(null);
    },
    onError: (error) => {
      showToast({
        type: 'error',
        title: 'Could not delete student',
        message: error instanceof Error ? error.message : 'Delete request failed',
      });
    },
  });

  const previewImportMutation = useMutation({
    mutationFn: ({
      csv,
      defaultAcademicYearId,
      defaultClassRoomId,
    }: {
      csv: string;
      defaultAcademicYearId: string;
      defaultClassRoomId: string;
    }) =>
      importStudentsApi(auth.accessToken!, {
        csv,
        mode: 'preview',
        allowPartial: true,
        defaultAcademicYearId,
        defaultClassRoomId,
      }),
    onSuccess: (result) => {
      setImportPreview(result);
    },
    onError: (error) => {
      setImportPreview(null);
      showToast({
        type: 'error',
        title: 'Could not preview import',
        message: error instanceof Error ? error.message : 'Preview request failed',
      });
    },
  });

  const commitImportMutation = useMutation({
    mutationFn: ({
      csv,
      defaultAcademicYearId,
      defaultClassRoomId,
    }: {
      csv: string;
      defaultAcademicYearId: string;
      defaultClassRoomId: string;
    }) =>
      importStudentsApi(auth.accessToken!, {
        csv,
        mode: 'commit',
        allowPartial: true,
        defaultAcademicYearId,
        defaultClassRoomId,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setIsImportPreviewOpen(false);
      setImportPreview(null);
      setImportCsv('');
      setImportFileName('');
      setImportAcademicYearId('');
      setImportClassRoomId('');
      showToast({
        type: 'success',
        title: 'Import complete',
        message: `${result.summary.importedRows ?? result.summary.validRows ?? 0} students imported. ${result.summary.invalidRows ?? 0} row(s) still had validation errors.`,
      });
    },
    onError: (error) => {
      showToast({
        type: 'error',
        title: 'Import failed',
        message: error instanceof Error ? error.message : 'Could not import students.',
      });
    },
  });

  const years = (yearsQuery.data ?? []) as any[];
  const classRooms = (classesQuery.data ?? []) as any[];
  const selectedImportAcademicYear = useMemo(
    () => years.find((year) => year.id === importAcademicYearId) ?? null,
    [years, importAcademicYearId]
  );
  const selectedImportClassRoom = useMemo(
    () => classRooms.find((room) => room.id === importClassRoomId) ?? null,
    [classRooms, importClassRoomId]
  );

  const students = studentsQuery.data?.items ?? [];
  const pagination =
    studentsQuery.data?.pagination ??
    ({
      page,
      pageSize,
      totalItems: 0,
      totalPages: 1,
    } as const);

  function openCreateStudent() {
    setEditingStudent(null);
    studentForm.reset({
      ...defaultStudentForm,
      academicYearId: years[0]?.id ?? '',
      classRoomId: classRooms[0]?.id ?? '',
    });
    setIsStudentModalOpen(true);
  }

  function openEditStudent(student: any) {
    setEditingStudent(student);
    studentForm.reset({
      studentCode: student.studentCode,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email ?? '',
      gender: student.gender ?? '',
      dateOfBirth: toDateInput(student.dateOfBirth),
      hasDisability: Boolean(student.hasDisability),
      disabilityType: student.disabilityType ?? '',
      academicYearId: student.currentEnrollment?.academicYear.id ?? years[0]?.id ?? '',
      classRoomId: student.currentEnrollment?.classRoom.id ?? classRooms[0]?.id ?? '',
    });
    setIsStudentModalOpen(true);
  }

  function closeImportPreview() {
    if (commitImportMutation.isPending) {
      return;
    }

    setIsImportPreviewOpen(false);
    setImportPreview(null);
    setImportCsv('');
    setImportFileName('');
    setImportAcademicYearId('');
    setImportClassRoomId('');
  }

  function runImportPreview(
    csv: string,
    defaultAcademicYearId: string,
    defaultClassRoomId: string
  ) {
    if (!defaultAcademicYearId || !defaultClassRoomId) {
      setImportPreview(null);
      return;
    }

    setImportPreview(null);
    previewImportMutation.mutate({
      csv,
      defaultAcademicYearId,
      defaultClassRoomId,
    });
  }

  async function handleFileSelect(file: File) {
    const isExcel =
      file.name.endsWith('.xlsx') ||
      file.name.endsWith('.xls') ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel';
    if (!isExcel) {
      showToast({
        type: 'error',
        title: 'Invalid file',
        message: 'Please upload an Excel file (.xlsx or .xls).',
      });
      return;
    }
    setIsImporting(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        showToast({ type: 'error', title: 'Invalid Excel', message: 'No sheet found.' });
        return;
      }
      const sheet = workbook.Sheets[sheetName];
      const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
        raw: false,
      }) as unknown[][];
      if (rows.length === 0) {
        showToast({ type: 'error', title: 'Empty file', message: 'Excel has no data.' });
        return;
      }
      const csv = buildCsvFromRows(rows);
      const initialAcademicYearId = yearFilter || years[0]?.id || '';
      const initialClassRoomId = classFilter || classRooms[0]?.id || '';

      setImportFileName(file.name);
      setImportCsv(csv);
      setImportAcademicYearId(initialAcademicYearId);
      setImportClassRoomId(initialClassRoomId);
      setImportPreview(null);
      setIsImportPreviewOpen(true);
      runImportPreview(csv, initialAcademicYearId, initialClassRoomId);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Import failed',
        message: err instanceof Error ? err.message : 'Could not import Excel file.',
      });
    } finally {
      setIsImporting(false);
    }
  }

  function openExcelPicker() {
    excelInputRef.current?.click();
  }

  async function downloadTemplate() {
    const XLSX = await import('xlsx');
    const headers = [
      'studentCode',
      'firstName',
      'lastName',
      'gender',
      'dateOfBirth',
      'hasDisability',
      'disabilityType',
      'enrolledAt',
    ];
    const exampleRow = [
      'STU-001',
      'Alice',
      'Uwase',
      'FEMALE',
      '2014-05-20',
      'yes',
      'Visual',
      '2026-09-01',
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    const blob = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const url = URL.createObjectURL(
      new Blob([blob], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'students-import-template.xlsx');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast({
      type: 'info',
      title: 'Template downloaded',
      message:
        'Fill in the student details, then choose the academic year and class in the preview step.',
    });
  }

  return (
    <SectionCard
      title="Students"
      subtitle="Enroll students, manage class assignments, and import/export records in bulk."
      action={
        <div className="flex flex-wrap gap-2">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleFileSelect(file);
              }
              event.target.value = '';
            }}
          />
          <div className="relative inline-block text-left">
            <button
              type="button"
              onClick={() => setOpenTopMenu((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-brand-100"
            >
              Excel
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openTopMenu ? 'rotate-180' : ''}`} />
            </button>
            {openTopMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setOpenTopMenu(false)} />
                <div className="absolute right-0 z-50 mt-1 w-48 rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      exportMutation.mutate();
                      setOpenTopMenu(false);
                    }}
                    className="block w-full text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                  >
                    {exportMutation.isPending ? 'Exporting...' : 'Export Excel'}
                  </button>
                  {hasPermission(auth.me, 'students.manage') ? (
                    <button
                      type="button"
                      onClick={() => {
                        openExcelPicker();
                        setOpenTopMenu(false);
                      }}
                      disabled={isImporting || previewImportMutation.isPending || commitImportMutation.isPending}
                      className="block w-full text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40"
                    >
                      {isImporting
                        ? 'Reading Excel...'
                        : previewImportMutation.isPending
                          ? 'Preparing preview...'
                          : 'Upload Excel'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      void downloadTemplate();
                      setOpenTopMenu(false);
                    }}
                    className="block w-full text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                  >
                    Template Excel
                  </button>
                </div>
              </>
            )}
          </div>
          {hasPermission(auth.me, 'students.manage') ? (
            <button
              type="button"
              onClick={openCreateStudent}
              className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white"
            >
              Add student
            </button>
          ) : null}
        </div>
      }
    >
      <div className="mb-4 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_4px_18px_rgba(15,23,42,0.055)]">
          <DataTableToolbar
            search={search}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            searchPlaceholder="Search by code or student name"
            searchAriaLabel="Search students"
            filters={[
              {
                id: 'year',
                label: 'Filter by academic year',
                value: yearFilter,
                options: [
                  { label: 'All years', value: '' },
                  ...years.map((year) => ({ label: year.name, value: year.id })),
                ],
                onChange: (value) => {
                  setYearFilter(value);
                  setPage(1);
                },
              },
              {
                id: 'class',
                label: 'Filter by class',
                value: classFilter,
                options: [
                  { label: 'All classes', value: '' },
                  ...classRooms.map((room) => ({
                    label: `${room.code} - ${room.name}`,
                    value: room.id,
                  })),
                ],
                onChange: (value) => {
                  setClassFilter(value);
                  setPage(1);
                },
              },
            ]}
            onReset={() => {
              setSearch('');
              setYearFilter('');
              setClassFilter('');
              setPage(1);
            }}
          />

          <div className="p-4">
        <DataTable
          exportable={false}
          ariaLabel="Students"
          columns={studentColumns}
          data={students}
          rowKey={(student) => student.id}
          showIndex
          loading={studentsQuery.isPending}
          skeletonRows={5}
          error={
            studentsQuery.isError
              ? { title: 'Could not load students', message: 'Please retry.' }
              : null
          }
          onRetry={() => void studentsQuery.refetch()}
          emptyTitle="No students found"
          emptyDescription={
            hasPermission(auth.me, 'students.manage')
              ? 'Add one manually or import Excel.'
              : 'No students match the current filters.'
          }
          pagination={{
            page: pagination.page,
            pageSize: pagination.pageSize,
            totalItems: pagination.totalItems,
            totalPages: pagination.totalPages,
            onPageChange: setPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setPage(1);
            },
            pageSizeOptions: [10, 20, 50, 100],
          }}
          rowActions={(student) => (
            <RowActions
              student={student}
              openActionsId={openActionsId}
              setOpenActionsId={setOpenActionsId}
              openEditStudent={openEditStudent}
              setStudentToDelete={setStudentToDelete}
              auth={auth}
            />
          )}
          minWidth={860}
          className="border-0 shadow-none"
        />
          </div>
        </div>

      <DrawerForm
        open={hasPermission(auth.me, 'students.manage') && isStudentModalOpen}
        title={editingStudent ? 'Edit Student' : 'Add Student'}
        onClose={() => {
          setIsStudentModalOpen(false);
          setEditingStudent(null);
          studentForm.reset(defaultStudentForm);
        }}
        onCancel={() => {
          setIsStudentModalOpen(false);
          setEditingStudent(null);
          studentForm.reset(defaultStudentForm);
        }}
        onSubmit={studentForm.handleSubmit((values) => {
          if (editingStudent) {
            updateStudentMutation.mutate({ id: editingStudent.id, values });
            return;
          }

          createStudentMutation.mutate(values);
        })}
        isLoading={createStudentMutation.isPending || updateStudentMutation.isPending}
        submitLabel={editingStudent ? 'Update student' : 'Create student'}
      >
        <label className="grid gap-1 text-sm font-semibold text-slate-800">
          Student Code
          <input
            className="rounded-lg border border-brand-200 px-3 py-2"
            {...studentForm.register('studentCode')}
          />
        </label>
        {studentForm.formState.errors.studentCode ? (
          <p className="text-xs text-red-700">{studentForm.formState.errors.studentCode.message}</p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            First Name
            <input
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('firstName')}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            Last Name
            <input
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('lastName')}
            />
          </label>
        </div>

        <label className="grid gap-1 text-sm font-semibold text-slate-800">
          Email Address (Optional)
          <input
            type="email"
            className="rounded-lg border border-brand-200 px-3 py-2"
            placeholder="student@example.com"
            {...studentForm.register('email')}
          />
        </label>
        {studentForm.formState.errors.email ? (
          <p className="text-xs text-red-700">{studentForm.formState.errors.email.message}</p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            Gender
            <select
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('gender')}
            >
              <option value="">Not set</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
              <option value="UNDISCLOSED">Undisclosed</option>
            </select>
          </label>

          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            Date of Birth
            <input
              type="date"
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('dateOfBirth')}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-brand-300 text-brand-500 focus:ring-brand-300"
              {...studentForm.register('hasDisability')}
            />
            Student has a disability
          </label>

          {studentForm.watch('hasDisability') ? (
            <label className="grid gap-1 text-sm font-semibold text-slate-800">
              Disability type / details
              <input
                className="rounded-lg border border-brand-200 px-3 py-2"
                placeholder="e.g. Visual, Hearing, Mobility, Intellectual"
                {...studentForm.register('disabilityType')}
              />
            </label>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            Academic Year
            <select
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('academicYearId')}
            >
              <option value="">Select year</option>
              {years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-sm font-semibold text-slate-800">
            Class
            <select
              className="rounded-lg border border-brand-200 px-3 py-2"
              {...studentForm.register('classRoomId')}
            >
              <option value="">Select class</option>
              {classRooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.code} - {room.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {(createStudentMutation.error as ApiClientError | null) ? (
          <p className="text-xs text-red-700">
            {(createStudentMutation.error as ApiClientError).message}
          </p>
        ) : null}
        {(updateStudentMutation.error as ApiClientError | null) ? (
          <p className="text-xs text-red-700">
            {(updateStudentMutation.error as ApiClientError).message}
          </p>
        ) : null}
      </DrawerForm>

      <AppDrawer
        open={isImportPreviewOpen}
        onClose={closeImportPreview}
        title="Preview student import"
        description="Review the spreadsheet rows, then choose the academic year and class that should apply to every uploaded student."
        size="wide"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeImportPreview}
              className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                !importCsv ||
                !importPreview ||
                !importAcademicYearId ||
                !importClassRoomId ||
                importPreview.summary.validRows === 0 ||
                previewImportMutation.isPending ||
                commitImportMutation.isPending
              }
              onClick={() =>
                commitImportMutation.mutate({
                  csv: importCsv,
                  defaultAcademicYearId: importAcademicYearId,
                  defaultClassRoomId: importClassRoomId,
                })
              }
              className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {commitImportMutation.isPending
                ? 'Importing...'
                : importPreview?.summary.validRows
                  ? `Import ${importPreview.summary.validRows} valid row${importPreview.summary.validRows === 1 ? '' : 's'}`
                  : 'No valid rows'}
            </button>
          </div>
        }
      >
        <div className="grid gap-5">
          <div className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/70 p-4 md:grid-cols-3 md:items-end">
            <div className="grid gap-1 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">
                {importFileName || 'Selected Excel file'}
              </p>
              <p>The current school will be applied to every imported student in this upload.</p>
            </div>

            <div className="rounded-lg border border-brand-100 bg-white px-3 py-3 text-sm text-slate-700">
              <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                School
              </span>
              <span className="mt-1 block font-semibold text-slate-900">
                {auth.me?.school?.displayName || auth.me?.tenant.name || 'Current school'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:col-span-1">
              <label className="grid gap-1 text-sm font-semibold text-slate-800">
                Academic year
                <select
                  value={importAcademicYearId}
                  onChange={(event) => {
                    const nextAcademicYearId = event.target.value;
                    setImportAcademicYearId(nextAcademicYearId);
                    if (importCsv) {
                      runImportPreview(importCsv, nextAcademicYearId, importClassRoomId);
                    }
                  }}
                  className="h-11 rounded-lg border border-brand-200 bg-white px-3 text-sm outline-none focus:border-brand-400"
                >
                  <option value="">Select academic year</option>
                  {years.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-sm font-semibold text-slate-800">
                Class
                <select
                  value={importClassRoomId}
                  onChange={(event) => {
                    const nextClassRoomId = event.target.value;
                    setImportClassRoomId(nextClassRoomId);
                    if (importCsv) {
                      runImportPreview(importCsv, importAcademicYearId, nextClassRoomId);
                    }
                  }}
                  className="h-11 rounded-lg border border-brand-200 bg-white px-3 text-sm outline-none focus:border-brand-400"
                >
                  <option value="">Select class</option>
                  {classRooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.code} - {room.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {previewImportMutation.isPending ? (
            <div className="grid gap-3">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="h-24 animate-pulse rounded-xl bg-brand-100" />
                <div className="h-24 animate-pulse rounded-xl bg-brand-100" />
                <div className="h-24 animate-pulse rounded-xl bg-brand-100" />
              </div>
              <div className="h-72 animate-pulse rounded-xl bg-brand-50" />
            </div>
          ) : null}

          {!previewImportMutation.isPending && !importPreview ? (
            <StateView
              title={
                importAcademicYearId && importClassRoomId
                  ? 'Could not preview this file'
                  : 'Choose academic year and class'
              }
              message={
                importAcademicYearId && importClassRoomId
                  ? 'Retry the preview after checking the selected academic year, class, and spreadsheet content.'
                  : 'Select the academic year and class that should be applied to all uploaded students.'
              }
              action={
                <button
                  type="button"
                  onClick={() =>
                    importCsv &&
                    runImportPreview(importCsv, importAcademicYearId, importClassRoomId)
                  }
                  disabled={!importAcademicYearId || !importClassRoomId}
                  className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white"
                >
                  Retry preview
                </button>
              }
            />
          ) : null}

          {importPreview ? (
            <div className="grid gap-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-brand-100 bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Total rows
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {importPreview.summary.totalRows}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                    Valid rows
                  </p>
                  <p className="mt-2 text-2xl font-bold text-emerald-900">
                    {importPreview.summary.validRows}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
                    Rows with issues
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-900">
                    {importPreview.summary.invalidRows}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-brand-100 bg-white">
                <div className="border-b border-brand-100 px-4 py-3 text-sm text-slate-700">
                  Import target:{' '}
                  <span className="font-semibold text-slate-900">
                    {auth.me?.school?.displayName || auth.me?.tenant.name || 'Current school'}
                  </span>
                  <span className="mx-2 text-slate-400">•</span>
                  <span className="font-semibold text-slate-900">
                    {selectedImportAcademicYear?.name || 'No academic year selected'}
                  </span>
                  <span className="mx-2 text-slate-400">•</span>
                  <span className="font-semibold text-slate-900">
                    {selectedImportClassRoom
                      ? `${selectedImportClassRoom.code} - ${selectedImportClassRoom.name}`
                      : 'No class selected'}
                  </span>
                  {importPreview.summary.invalidRows > 0 ? (
                    <span className="ml-2 text-slate-600">
                      Only valid rows will be created. Invalid rows will be skipped.
                    </span>
                  ) : null}
                </div>

                <div className="max-h-[520px] overflow-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="bg-brand-50/70 text-slate-700">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Row</th>
                        <th className="px-3 py-2 font-semibold">Student</th>
                        <th className="px-3 py-2 font-semibold">Academic year</th>
                        <th className="px-3 py-2 font-semibold">Class</th>
                        <th className="px-3 py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.rows.map((row) => {
                        const academicYearLabel = selectedImportAcademicYear?.name || '-';
                        const classLabel = selectedImportClassRoom
                          ? `${selectedImportClassRoom.code} - ${selectedImportClassRoom.name}`
                          : '-';

                        return (
                          <tr key={row.rowNumber} className="border-t border-brand-50 align-top">
                            <td className="px-3 py-3 text-slate-600">{row.rowNumber}</td>
                            <td className="px-3 py-3">
                              <p className="font-semibold text-slate-900">
                                {row.firstName || '-'} {row.lastName || ''}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.studentCode || 'Missing student code'}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-slate-700">{academicYearLabel}</td>
                            <td className="px-3 py-3 text-slate-700">{classLabel}</td>
                            <td className="px-3 py-3">
                              {row.errors.length ? (
                                <span className="text-xs font-semibold text-rose-700">
                                  {row.errors.join('; ')}
                                </span>
                              ) : (
                                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">
                                  Ready to import
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </AppDrawer>

      <ConfirmDrawer
        open={Boolean(studentToDelete)}
        onCancel={() => setStudentToDelete(null)}
        title="Delete Student"
        message={`This will archive ${
          studentToDelete?.name ?? 'this student'
        } and remove active enrollment links. This action cannot be undone from this screen.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (studentToDelete) {
            deleteStudentMutation.mutate(studentToDelete.id);
          }
        }}
        isDestructive
        isLoading={deleteStudentMutation.isPending}
      />
    </SectionCard>
  );
}
