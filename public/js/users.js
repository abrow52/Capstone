//adding and deleting users

import { db, secondaryAuth } from "./firebase.js";
import {collection, doc, setDoc, getDocs, query, where, writeBatch} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import {showForm, hideForm} from "./utilities.js";
import {createUserWithEmailAndPassword, deleteUser} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

//adding users

const addUserForm = document.getElementById("addUserForm");

addUserForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("newUserName").value.trim();
    const password = document.getElementById("newUserPassword").value;
    const title = document.getElementById("newTitle").value.trim();
    const email = document.getElementById("newEmail").value.trim();

    let authenticatedUser = null;

    try {
        if (!name || !password || !title || !email) {
            alert("Please complete all fields.");
            return;
        }

        // check is the user already exists
        const snapshot = await getDocs(collection(db, "userInfo"));

        const userExists = snapshot.docs.some(userDoc =>
            userDoc.data().Name?.toLowerCase() === name.toLowerCase()
        );

        if (userExists) {
            alert("User already exists.");
            return;
        }

        // make the firebase auth account
        const userCredential = await createUserWithEmailAndPassword(
            secondaryAuth,
            email,
            password
        );

        authenticatedUser = userCredential.user;

        // make employee doc
        const userRef = doc(collection(db, "userInfo"));

        await setDoc(userRef, {
            Name: name,
            Title: title,
            UserID: userRef.id,
            AuthUID: authenticatedUser.uid
        });

        // make employee contact doc
        await setDoc(doc(collection(db, "EmployeeContact")), {
            Email: email,
            id: userRef
        });

        alert("User added successfully!");

        addUserForm.reset();
        hideForm("addUserForm");

    } catch (error) {
        console.error("Error adding user:", error);

        if (authenticatedUser) {
            try {
                await deleteUser(authenticatedUser);
            } catch (cleanupError) {
                console.error("Could not remove Auth account:", cleanupError);
            }
        }

        alert("Failed to add user: " + error.message);
    }
});

// unhide add user form

const addUserBtn = document.getElementById("addUserBtn");
const cancelAddUserBtn = document.getElementById("cancelAddUserBtn");

addUserBtn.addEventListener("click", () => {
    showForm("addUserForm");
});

cancelAddUserBtn.addEventListener("click", () => {
    hideForm("addUserForm");
});

//deleting users

async function findEmployeeRecords(collectionName, fieldName, employeeId, employeeRef) {

    const values = [
        employeeId,
        employeeRef.path,
        employeeRef
    ];

    const results = await Promise.all(
        values.map(value =>
            getDocs(
                query(
                    collection(db, collectionName),
                    where(fieldName, "==", value)
                )
            )
        )
    );

    const uniqueDocuments = new Map();

    results.forEach(snapshot => {
        snapshot.forEach(document => {
            uniqueDocuments.set(document.ref.path, document.ref);
        });
    });

    return Array.from(uniqueDocuments.values());
}


export async function deleteEmployee(employeeId) {

    if (!employeeId) {
        throw new Error("Employee ID is missing.");
    }

    try {
        const employeeRef = doc(db, "userInfo", employeeId);
        const employeeSnapshot = await getDocs(
            query(
                collection(db, "userInfo"),
                where("__name__", "==", employeeId)
            )
        );

        if (employeeSnapshot.empty) {
            throw new Error("Employee could not be found.");
        }

        // check the other collections for user refs
        const [
            contactRecords,
            availabilityRecords,
            requestRecords
        ] = await Promise.all([

            findEmployeeRecords(
                "EmployeeContact",
                "id",
                employeeId,
                employeeRef
            ),

            findEmployeeRecords(
                "availability",
                "id",
                employeeId,
                employeeRef
            ),

            findEmployeeRecords(
                "Requests",
                "UserID",
                employeeId,
                employeeRef
            )
        ]);


        // find scheduled shifts
        const scheduleSnapshot = await getDocs(
            collection(db, "schedule")
        );

        const scheduleUpdates = [];

        for (const scheduleDocument of scheduleSnapshot.docs) {

            const scheduleData = scheduleDocument.data();

            if (!scheduleData.schedule) continue;

            const updatedSchedule = {
                ...scheduleData.schedule
            };

            let scheduleChanged = false;

            for (const [weekday, daySchedule] of
                Object.entries(updatedSchedule)) {

                if (!daySchedule || typeof daySchedule !== "object") {
                    continue;
                }

                const updatedDay = { ...daySchedule };
                let dayChanged = false;

                for (const [shiftKey, shift] of
                    Object.entries(updatedDay)) {

                    if (shift?.Associate?.path === employeeRef.path) {

                        // remove only this users assignment
                        delete updatedDay[shiftKey];

                        dayChanged = true;
                    }
                }

                if (dayChanged) {
                    updatedSchedule[weekday] = updatedDay;
                    scheduleChanged = true;
                }
            }

            if (scheduleChanged) {
                scheduleUpdates.push({
                    ref: scheduleDocument.ref,
                    schedule: updatedSchedule
                });
            }
        }

        const operations = [];

        // update schedules
        scheduleUpdates.forEach(update => {
            operations.push({
                type: "update",
                ref: update.ref,
                data: {
                    schedule: update.schedule
                }
            });
        });

        // delete records
        const relatedRecords = [
            ...contactRecords,
            ...availabilityRecords,
            ...requestRecords
        ];

        relatedRecords.forEach(ref => {
            operations.push({
                type: "delete",
                ref: ref
            });
        });

        // delete userInfo doc last
        operations.push({
            type: "delete",
            ref: employeeRef
        });

        for (let i = 0; i < operations.length; i += 500) {

            const batch = writeBatch(db);
            const currentOperations = operations.slice(i, i + 500);

            currentOperations.forEach(operation => {

                if (operation.type === "update") {
                    batch.update(
                        operation.ref,
                        operation.data
                    );
                } else {
                    batch.delete(operation.ref);
                }

            });

            await batch.commit();
        }

        return {
            success: true,
            contactRecordsDeleted: contactRecords.length,
            availabilityRecordsDeleted: availabilityRecords.length,
            requestRecordsDeleted: requestRecords.length,
            scheduleDocumentsUpdated: scheduleUpdates.length
        };

    } catch (error) {

        console.error("Error deleting employee:", error);

        throw error;
    }
}
