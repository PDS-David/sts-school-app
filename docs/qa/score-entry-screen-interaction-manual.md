# Score-entry screen interaction QA

Status: **manual UI verification required**. The repository's automated score-entry tests currently exercise extracted workflow functions and source contracts; they do not render `ScoreEntryScreen` or simulate React Native picker/button events.

## Why there is no rendered component test yet

At the verified branch baseline, neither the mobile workspace nor the root lockfile includes a React Native renderer/test stack:

- `react-test-renderer`
- `@testing-library/react-native`
- `jest` / `jest-expo`
- `jsdom`

The mobile workspace has TypeScript checking and Expo run scripts, while the existing focused tests use Node's built-in test runner with `tsx`. No component-test setup or shared render helpers exist. A rendered test would require introducing and validating a compatible renderer and module-mocking setup for React Native 0.85 / React 19 / Expo SDK 56. This task deliberately does not add an unverified test dependency or mislabel workflow-function tests as UI tests.

## Safe test setup

1. Use a **local or isolated staging backend and test database only**. Do not use production credentials, production API URLs, or production student records.
2. Use a teacher account with two authorized score-entry classes. For the mixed-role case, the teacher should have class-teacher authority for one class and subject-teacher authority for the other.
3. Ensure both classes have at least one enrolled test student, an active term, and at least one subject authorized for the teacher in each class.
4. Ensure one known saved score exists for the test student in the second class and selected subject.
5. Start the existing Expo web target from PowerShell:
   ```powershell
   cd C:\path\to\sts-school-app\mobile
   npm run web
   ```
   Open the local Expo web URL in Chrome. Confirm the app's resolved API URL points to the isolated backend before signing in. The repository's normal app configuration may point at production; change only a local, uncommitted test configuration to the local/staging API URL and restore it after the session.
6. Open Chrome DevTools → Network. Enable **Preserve log** and filter requests by `academic/subjects`, `students`, and `scores`.

## Test A — second-class subject failure and retry

1. Sign in as the test teacher and open Score Entry.
2. Wait for the initial authorized class list. Record the alphabetically first and second class names.
3. In DevTools → Network request blocking, add a pattern matching `*academic/subjects*`.
4. In the **Select score-entry class** picker, choose the second class.
5. Verify the subject lookup for that class fails and the screen shows the subject-load error with the **Retry subjects** button.
6. Remove the request-blocking pattern (do not change the selected class).
7. Tap **Retry subjects**.
8. Verify all of the following:
   - The class picker still displays the second class.
   - A new `GET /academic/subjects` request is made with `class_name` equal to the second class and the teacher's school code.
   - The returned subject choices belong to that class's authorized subject scope.
   - The screen leaves the error state and permits subject selection.
   - Initial setup endpoints (classes/terms/schools) are not rerun by this subject-only retry.

Pass criterion: the selected class is unchanged throughout the retry, and the retry request is scoped to that same class.

## Test B — stale subject response after switching classes

For a deterministic out-of-order response, use a local HTTP debugging proxy such as Fiddler Classic on Windows to delay only the first class's subject response:

1. Configure the browser to use the local proxy and trust its local HTTPS certificate if the isolated staging API uses HTTPS. Do not intercept production traffic.
2. In Fiddler Classic → Rules → Customize Rules, add the following inside `Handlers`:
   ```js
   static function OnBeforeResponse(oSession: Session) {
     if (oSession.uriContains("/academic/subjects") &&
         (oSession.uriContains("class_name=Primary%205") ||
          oSession.uriContains("class_name=Primary+5"))) {
       System.Threading.Thread.Sleep(8000);
     }
   }
   ```
   Replace `Primary 5` with the actual first test class, adapting the encoded space if necessary. Save the rules.
3. In Score Entry, select that first class and immediately select the other authorized class while the first class's subject response is delayed.
4. Wait for the second class's subject response and then for the delayed first-class response to arrive.
5. Verify the class picker still shows the second class, the subject picker contains only the second class's authorized subjects, and the section heading uses the second class.
6. Inspect Network and confirm both requests were sent with their respective `class_name` values.

Pass criterion: arrival of the delayed first-class response must not replace the second class's subjects or selected class. Remove the delay rule and proxy after the test.

## Test C — saved scores load for the selected class

1. Select the second class, an authorized subject, and the active term.
2. Wait for the roster and saved-score requests to finish.
3. Inspect `GET /scores?class_name=...&subject_id=...&term_id=...` in Network.
4. Verify the query uses the selected class, subject, and term.
5. Verify the known saved CA1, CA2, exam, and remark values appear in the matching student's inputs. Verify a student with no saved record remains blank.
6. Switch to the other class and verify its roster and score request are independently scoped; values from the prior class must not appear in the new class's rows.

Pass criterion: displayed inputs reflect the selected class's server response, not a previous class or blank fallback after a failed load.

## Test D — failed and queued writes are not reported as saved

Use a disposable test student and a mark that is safe to overwrite.

**Server failure**

1. Change one score input and use DevTools request blocking or the isolated test proxy to make `POST /scores/bulk` fail with a server error.
2. Tap **Save All Scores**.
3. Verify the screen reports **Could not save scores**, not **Scores saved**.
4. Retry the same value after removing the failure. Verify a second `POST /scores/bulk` is sent. The screen must not say there are no changes merely because the failed request returned.

**Offline queue**

1. Change a score input. Put the test app/device offline using the browser's Network → Offline setting or Android airplane mode.
2. Tap **Save All Scores** and verify the app reports **Not yet confirmed as saved** (the offline client queues eligible score writes with HTTP 202).
3. Keep the app open. Verify it does not show **Scores saved** and the entered value remains visible.
4. Restore connectivity and observe the sync banner/outbox result. If the server rejects the queued write, verify it is reported as failed rather than saved.
5. While the write remains unconfirmed, tap Save again for the same edited value when the UI allows it. Verify it is still treated as unsaved work rather than silently considered part of the saved baseline.

Pass criterion: only a server-confirmed successful response may advance the saved baseline or show **Scores saved**. A failed or queued response must not.

## Evidence to record

For each test, record pass/fail, browser/device and OS, app commit SHA, teacher test-account role grants (no credentials), selected class/subject/term, relevant request query parameters/statuses, and screenshots of the selected class/error/success state. Redact student names, IDs, tokens, and school-sensitive data before sharing evidence.

This procedure does not alter backend authorization, production data, PR #1151, or another agent's branch. No APK is required for the web procedure; an already-installed development client can be used for the corresponding native Picker/button checks.
