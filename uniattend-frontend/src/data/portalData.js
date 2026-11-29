export const studentProfile = {
    name: "John Doe",
    displayName: "John Doe",
    initials: "JD",
    matric: "ST007"
};

export const lecturerProfile = {
    name: "Dr. Ahmad",
    initials: "DA",
    courses: ["CPC353"]
};

export const ATTENDANCE_TARGET = 80;

export const ATTENDANCE_STATUSES = [
    "Not marked",
    "Present",
    "Absent",
    "Pending Review"
];

export const DEFAULT_SEMESTER = "Sem 1 2026/2027";

export const initialSemesters = [
    {
        id: "sem-1-2026-2027",
        name: "Sem 1 2026/2027",
        startDate: "2026-09-01",
        endDate: "2027-02-28"
    },
    {
        id: "sem-2-2026-2027",
        name: "Sem 2 2026/2027",
        startDate: "2027-03-01",
        endDate: "2027-08-31"
    }
];

export const coursesData = [
    {
        code: "CPC353",
        name: "Data Analytics",
        semester: DEFAULT_SEMESTER,
        lecturer: "Dr. Ahmad",
        accent: "purple"
    },
    {
        code: "CPC354",
        name: "Software Engineering",
        semester: DEFAULT_SEMESTER,
        lecturer: "Dr. Lim",
        accent: "green"
    },
    {
        code: "CPC355",
        name: "Computer Networks",
        semester: DEFAULT_SEMESTER,
        lecturer: "Dr. Tan",
        accent: "orange"
    },
    {
        code: "CPC356",
        name: "Artificial Intelligence",
        semester: DEFAULT_SEMESTER,
        lecturer: "Dr. Lee",
        accent: "blue"
    }
];

export const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday"
];

const firstSept2026ByDay = {
    Tuesday: "2026-09-01",
    Wednesday: "2026-09-02",
    Thursday: "2026-09-03",
    Friday: "2026-09-04",
    Saturday: "2026-09-05",
    Sunday: "2026-09-06",
    Monday: "2026-09-07"
};

const classSlots = [
    ["Monday", "08:00", "08:50", "CPC353", "DK G"],
    ["Monday", "10:00", "10:50", "CPC354", "Lab 2"],
    ["Monday", "14:00", "14:50", "CPC355", "DK H"],

    ["Tuesday", "09:00", "09:50", "CPC356", "DK A"],
    ["Tuesday", "15:00", "16:00", "CPC353", "Lab 1"],

    ["Wednesday", "08:00", "08:50", "CPC354", "DK B"],
    ["Wednesday", "11:00", "11:50", "CPC355", "DK H"],

    ["Thursday", "10:00", "10:50", "CPC356", "DK A"],
    ["Thursday", "16:00", "16:50", "CPC353", "Lab 1"],

    ["Friday", "08:00", "08:50", "CPC355", "DK H"],
    ["Friday", "12:00", "12:50", "CPC354", "Lab 2"]
];

export const timetableData = classSlots.map(
    ([day, start, end, code, location], index) => ({
        id: index + 1,
        day,
        frequency: "weekly",
        startDate: firstSept2026ByDay[day],
        start,
        end,
        code,
        location
    })
);

export const studentRoster = [
    {
        matric: studentProfile.matric,
        name: studentProfile.name
    },
    { matric: "ST001", name: "Alex Tan" },
    { matric: "ST002", name: "Sarah Lim" },
    { matric: "ST003", name: "Daniel Lee" },
    { matric: "ST004", name: "Emily Wong" },
    { matric: "ST005", name: "Ryan Chen" },
    { matric: "ST006", name: "Olivia Ng" }
];

export function createRecords(
    studentStatus = "Not marked",
    otherStatuses = []
) {
    return studentRoster.map((student, index) => ({
        ...student,
        status: index === 0
            ? studentStatus
            : otherStatuses[index - 1] ?? "Not marked"
    }));
}

// Historical attendance records.

const attendanceHistory = [
    ["CPC353", "2026-11-03", "08:00", "08:50", "Present"],
    ["CPC353", "2026-11-06", "10:00", "10:50", "Present"],
    ["CPC353", "2026-11-10", "08:00", "08:50", "Absent"],
    ["CPC353", "2026-11-13", "14:00", "14:50", "Present"],
    ["CPC353", "2026-11-17", "10:00", "10:50", "Present"],

    ["CPC354", "2026-11-04", "10:00", "10:50", "Present"],
    ["CPC354", "2026-11-07", "14:00", "14:50", "Present"],
    ["CPC354", "2026-11-11", "10:00", "10:50", "Present"],
    ["CPC354", "2026-11-14", "15:00", "15:50", "Absent"],

    ["CPC355", "2026-11-05", "08:00", "08:50", "Present"],
    ["CPC355", "2026-11-12", "11:00", "11:50", "Present"],
    ["CPC355", "2026-11-19", "14:00", "14:50", "Present"],

    ["CPC356", "2026-11-03", "09:00", "09:50", "Present"],
    ["CPC356", "2026-11-05", "10:00", "10:50", "Present"],
    ["CPC356", "2026-11-10", "09:00", "09:50", "Present"],
    ["CPC356", "2026-11-12", "10:00", "10:50", "Present"]
];

export const initialSessions = attendanceHistory.map(
    ([code, date, start, end, status], index) => ({
        id: `history-${index + 1}`,
        code,
        date,
        start,
        end,
        location: "",
        records: createRecords(status)
    })
);

// Additional lecturer attendance records.

initialSessions.push(
    {
        id: "session-101",
        code: "CPC353",
        date: "2026-11-23",
        start: "08:00",
        end: "08:50",
        location: "DK G",
        records: createRecords("Not marked", [
            "Present",
            "Present",
            "Absent",
            "Present",
            "Present",
            "Pending Review"
        ])
    },
    {
        id: "session-102",
        code: "CPC353",
        date: "2026-11-24",
        start: "15:00",
        end: "16:00",
        location: "Lab 1",
        records: createRecords("Not marked", [
            "Present",
            "Present",
            "Present",
            "Absent",
            "Present",
            "Present"
        ])
    }
);

export const initialEnrollments = studentRoster.map(student => ({
    id: student.matric,
    matric: student.matric,
    courses: coursesData.map(course => course.code),
    semester: "Sem 1 2026/2027",
    updatedAt: "2026-09-01T00:00:00Z"
}));

export const initialAccounts = [
    {
        id: "USR-1001",
        name: studentProfile.name,
        email: "john.doe@uniattend.edu",
        idNumber: studentProfile.matric,
        role: "student",
        department: "Computer Science",
        courses: coursesData.map(course => course.code),
        password: "password123",
        status: "Active",
        createdAt: "2026-09-01"
    },
    {
        id: "USR-1002",
        name: lecturerProfile.name,
        email: "ahmad@uniattend.edu",
        idNumber: "LEC-1001",
        role: "lecturer",
        department: "Computer Science",
        courses: lecturerProfile.courses,
        password: "password123",
        status: "Active",
        createdAt: "2026-09-01"
    },
    {
        id: "USR-1000",
        name: "System Admin",
        email: "admin@uniattend.edu",
        idNumber: "ADM-0001",
        role: "admin",
        department: "Academic Administration",
        password: "password123",
        status: "Active",
        createdAt: "2026-09-01"
    },
    {
        id: "USR-1003",
        name: "Alex Tan",
        email: "alex.tan@uniattend.edu",
        idNumber: "ST001",
        role: "student",
        department: "Computer Science",
        courses: coursesData.map(course => course.code),
        password: "password123",
        status: "Active",
        createdAt: "2026-09-01"
    },
    {
        id: "USR-1004",
        name: "Dr. Lim",
        email: "lim@uniattend.edu",
        idNumber: "LEC-1002",
        role: "lecturer",
        department: "Software Engineering",
        courses: ["CPC354"],
        password: "password123",
        status: "Active",
        createdAt: "2026-09-01"
    }
];

export const initialNotifications = [
    {
        id: "notification-1",
        course: "CPC353",
        title: "Data Analytics practical session",
        message:
            "Please bring your laptop with Python and Jupyter Notebook installed for the upcoming practical session.",
        category: "Class Update",
        updateType: null,
        postedBy: "Dr. Ahmad",
        createdAt: "2026-11-24T02:00:00Z",
        read: false
    },
    {
        id: "notification-2",
        course: "CPC354",
        title: "Assignment submission reminder",
        message:
            "The upcoming assignment is due on Friday at 11:59 PM.",
        category: "Assignment",
        updateType: null,
        postedBy: "Dr. Lim",
        createdAt: "2026-11-23T02:00:00Z",
        read: false
    },
    {
        id: "notification-3",
        course: "CPC355",
        title: "Network security lecture slides",
        message:
            "Chapter 6 lecture slides and packet-capture exercises are now available.",
        category: "Announcement",
        updateType: null,
        postedBy: "Dr. Tan",
        createdAt: "2026-11-20T02:00:00Z",
        read: true
    },
    {
        id: "notification-4",
        course: "CPC356",
        title: "AI laboratory worksheet",
        message:
            "Complete Part A of the laboratory worksheet before your scheduled class.",
        category: "Class Reminder",
        updateType: null,
        postedBy: "Dr. Lee",
        createdAt: "2026-11-18T02:00:00Z",
        read: true
    }
];