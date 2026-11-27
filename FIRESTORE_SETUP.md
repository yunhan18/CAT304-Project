# UniAttend Firestore setup

Use the Firebase project **`cat304-project-9a232`** and the **`(default)`** Firestore database. If you need to create it, choose **Standard** and **Production mode**. For the first class, add **two user documents and one course document**. UniAttend creates attendance records when you schedule the class.

## 1. Get the lecturer and student UIDs

In the Firebase console, open **Authentication → Users**. Use an existing lecturer and student account, or enable **Email/Password** under **Sign-in method** and add the two accounts. Copy the **User UID** for each account. The examples below use `LECTURER_UID` and `STUDENT_UID` as placeholders.

Keep account passwords in Firebase Authentication. The Firestore profiles contain the user’s name, email, and role.

## 2. Add the two user profiles

Open **Firestore Database → Data → Start collection**. Enter `uniattendUsers` as the collection ID. Use the lecturer’s **actual Firebase Authentication UID** as the first document ID. In that collection, click **Add document** and use the student’s actual UID for the second document.

| Field | Type | Lecturer example | Student example |
| --- | --- | --- | --- |
| `name` | string | `Dr. Aina` | `Amir Tan` |
| `email` | string | The lecturer’s Auth email | The student’s Auth email |
| `role` | string | `lecturer` | `student` |
| `matric` | string | `STAFF001` | `ST007` |

Enter the role in lowercase. Use your own names, emails, and staff or student numbers.

## 3. Add a course

From the top level of **Firestore → Data**, click **Start collection** again and enter `uniattendCourses`. Set the document ID to the course code, for example `CPC353`.

| Field | Type | Example value |
| --- | --- | --- |
| `code` | string | `CPC353` |
| `name` | string | `Internet Programming` |
| `description` | string | `Semester 1 class` |
| `lecturer` | string | `Dr. Aina` |
| `lecturer_id` | string | The actual `LECTURER_UID` from step 1 |
| `students` | array | One map per enrolled student |

For the `students` field, choose **array**, then set its first item (index `0`) to **map**. Add these three fields inside the map:

| Map field | Type | Example value |
| --- | --- | --- |
| `student` | string | The actual `STUDENT_UID` from step 1 |
| `name` | string | `Amir Tan` |
| `matric` | string | `ST007` |

Add another map for each additional student. The app uses the UIDs in `lecturer_id` and `students[].student` to decide who can see the course.

## 4. Connect the app and verify a class

Under **Project settings → Service accounts**, generate a Firebase Admin key if you need one. Keep the JSON outside the repository. Replace the example path below with its actual path, or set that path in the git-ignored `uniattend-backend/.env`.

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:/path/to/your-service-account.json"
npm run dev
```

After the connection check passes, open [http://localhost:5175/](http://localhost:5175/) and sign in with the lecturer account. Go to **Class Management → Schedule a class**, select the course, and save. Firestore should then show a document under `uniattendSessions` with the class details and a `records` entry for each enrolled student. Sign in as the student to check that the class appears in their timetable and attendance view.

