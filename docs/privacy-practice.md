# Economics Practice privacy

A student accepts the storage notice before starting practice. The response service assigns an anonymous profile a random identifier. Google sign-in associates a verified email address and a provider-subject hash with an account. Linking an existing anonymous history requires the learner’s explicit choice.

The service retains the question version and presentation, submitted response, receipt, confidence when supplied, hints, timing, rubric credit and optional notes. Written papers retain the attempt, section deadline, submitted revisions and any self-score. Offline practice stores downloaded training questions and device saves in IndexedDB. The service grades synced answers from its own immutable copy. Classroom work requires an account. A personal browser credential grants access to the owner’s records.

The practice pages load their own scripts and graphics. Google Identity Services loads when the learner chooses Google sign-in. The practice application does not send student writing to a language model. Instructors use the first-party response service for teaching and item analysis.

## Download

Choose **Download my data** on the practice home or privacy page. The JSON file includes profile information, sessions, presentations, responses, hints, notes, separately retained submissions, assignments, written papers, available revisions and self-scored rubrics. It includes pending work found on the current device for sessions owned by the profile. Export reads bounded pages through each ledger’s high-water mark. The owner can still be working while the export runs, so the sections can have different cutoff times. Downloaded records from an unfinished assessment omit its key. Earlier overwritten paper drafts from before revision storage began can have a receipt without recoverable text.

## Delete

On the privacy page, type **DELETE** and choose **Delete my profile and responses**. The service verifies the current credential and a ten-minute confirmation tied to that profile. One database transaction removes personal responses, notes, presentations, hints, assignment memberships, written papers, model pins for deleted sessions, and credentials. A hashed confirmation receipt contains the completion time and no account identifier. If the network drops during deletion, the browser checks that receipt on the next visit before clearing its corresponding local records. The server keeps the shared question bank and model release history used by other learners.

Deletion on one device cannot erase a previously downloaded file, a copy on a different device, an instructor’s prior export, or published aggregate statistics. The hosting provider controls backup retention. No production records were accessed or deleted to test this feature.
