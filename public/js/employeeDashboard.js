//the employee dashbord

import { db, auth } from "./firebase.js";
import {collection, getDocs, getDoc, query, where, addDoc, updateDoc, deleteDoc, doc, Timestamp} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { formatShiftTime, weekdays, getMinimumRequestDate, isRequestDateValid, showForm, hideForm } from "./utilities.js";
import { deleteEmployee } from "./users.js";
import {EmailAuthProvider, reauthenticateWithCredential, updatePassword} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

const currentUserID = sessionStorage.getItem("userID");
const currentTitle = sessionStorage.getItem("Title");
const isManager = currentTitle === "Manager";

if (!currentUserID) {
    throw new Error("No logged-in user was found.");
}

const userCollection = collection(db, "userInfo");
const contactCollection = collection(db, "EmployeeContact");
const availabilityCollection = collection(db, "availability");

function getLinkedUserID(value) {
    if (typeof value === "string") {
        return value;
    }

    if (value && typeof value.path === "string") {
        return value.path.startsWith("userInfo/")
            ? value.path.substring("userInfo/".length)
            : null;
    }

    return null;
}

let currentUserDocID;
let currentUserInfo;
let currentContactInfo;
let currentContactDocID;
let availabilityRecords = [];

//load dashboard
async function loadDashboard() {
    try {
        // Session userID is doc id
        currentUserDocID = currentUserID;

        // get users doc
        const userDoc = await getDoc(
            doc(db, "userInfo", currentUserDocID)
        );

        if (!userDoc.exists()) {
            throw new Error("User information could not be found.");
        }

        currentUserInfo = userDoc.data();
        const userRef = doc(db, "userInfo", currentUserDocID);
        //get contact info
        const contactSnapshot = await getDocs(contactCollection);

        const matchingContacts = contactSnapshot.docs.filter(contactDoc => {
            const contact = contactDoc.data();
            return getLinkedUserID(contact.id) === currentUserDocID;
        });

        currentContactDocID = null;
        currentContactInfo = {};

        if (matchingContacts.length > 0) {
            const contactDoc = matchingContacts[0];

            currentContactDocID = contactDoc.id;
            currentContactInfo = contactDoc.data();
        }

        // get users availability
        const [availabilityStringSnapshot, availabilityRefSnapshot] =
            await Promise.all([
                getDocs(query(
                    availabilityCollection,
                    where("id", "==", currentUserDocID)
                )),
                getDocs(query(
                    availabilityCollection,
                    where("id", "==", userRef)
                ))
            ]);

        const availabilityDocs = new Map();

        [
            ...availabilityStringSnapshot.docs,
            ...availabilityRefSnapshot.docs
        ].forEach(item => availabilityDocs.set(item.id, item));

        availabilityRecords = [...availabilityDocs.values()].map(item => ({
            docID: item.id,
            ...item.data()
        }));

        displayMyInformation();
        displayAvailability();

        if (isManager) {
            document.getElementById(
                "employeeDirectorySection"
            ).style.display = "block";

            await loadEmployeeDirectory();
        }

        createAvailabilityInputs();

    } catch (error) {
        console.error("Dashboard loading error:", error);
        alert("There was a problem loading your dashboard.");
    }
}

//display and edit info
const editMyInfoBtn = document.getElementById("editMyInfo");
const myInformationContainer = document.getElementById("myInformation");

// display employee information
function displayMyInformation() {
    myInformationContainer.innerHTML = "";

    const fields = [
        ["Name", currentUserInfo.Name],
        ["Title", currentUserInfo.Title],
        ["Email", currentContactInfo.Email],
        ["Phone", currentContactInfo.PhoneNumber],
        ["Address", currentContactInfo.Address],
        ["Weekly Hours", currentUserInfo.Hours]
    ];

    fields.forEach(([label, value]) => {
        const paragraph = document.createElement("p");
        const strong = document.createElement("strong");

        strong.textContent = `${label}: `;
        paragraph.append(
            strong,
            document.createTextNode(value ?? "Not provided")
        );

        myInformationContainer.appendChild(paragraph);
    });
}

function editMyInformation() {
    myInformationContainer.innerHTML = "";

    const fields = [
        {
            label: "Name",
            id: "editName",
            value: currentUserInfo.Name,
            required: true
        },
        {
            label: "Email",
            id: "editEmail",
            value: currentContactInfo.Email,
            type: "email"
        },
        {
            label: "Phone Number",
            id: "editPhone",
            value: currentContactInfo.PhoneNumber,
            type: "tel"
        },
        {
            label: "Address",
            id: "editAddress",
            value: currentContactInfo.Address
        },
        {
            label: "Weekly Hours",
            id: "editHours",
            value: currentUserInfo.Hours,
            type: "number",
            required: true,
            min: 0,
            step: 1
        }
    ];

    const editForm = document.createElement("form");
    editForm.id = "inlineEditForm";

    fields.forEach(field => {
        const wrapper = document.createElement("div");
        wrapper.className = "mb-3";

        const label = document.createElement("label");
        label.htmlFor = field.id;
        label.className = "form-label";
        label.textContent = field.label;

        const input = document.createElement("input");
        input.type = field.type || "text";
        input.id = field.id;
        input.className = "form-control";
        input.value = field.value ?? "";
        input.required = Boolean(field.required);

        if (field.min !== undefined) {
            input.min = field.min;
        }

        if (field.step !== undefined) {
            input.step = field.step;
        }

        wrapper.append(label, input);
        editForm.appendChild(wrapper);
    });

    // save btn
    const saveButton = document.createElement("button");
    saveButton.type = "submit";
    saveButton.className = "btn btn-success me-2";
    saveButton.textContent = "Save Changes";

    // cancel btn
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "btn btn-secondary";
    cancelButton.textContent = "Cancel";

    editForm.append(saveButton, cancelButton);
    myInformationContainer.appendChild(editForm);

    // stop editing
    cancelButton.addEventListener("click", () => {
        displayMyInformation();
        editMyInfoBtn.style.display = "inline-block";
    });

    // Save changes
    editForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        try {
            const newName =
                document.getElementById("editName").value.trim();
            
            const newHours = Number(
                document.getElementById("editHours").value
            );
            
            if (
                document.getElementById("editHours").value.trim() === "" ||
                !Number.isInteger(newHours) ||
                newHours < 0
            ) {
                alert("Please enter a valid whole number for weekly hours.");
                return;
            }

            const newContact = {
                Address: document.getElementById("editAddress").value.trim(),
                Email: document.getElementById("editEmail").value.trim(),
                PhoneNumber: document.getElementById("editPhone").value.trim(),
                id: currentUserDocID
            };

            if (!newName) {
                alert("Please enter your name.");
                return;
            }

            // update name and/or hours
            await updateDoc(
                doc(db, "userInfo", currentUserDocID),
                {
                    Name: newName,
                    Hours: newHours
                }
            );

            // update or create contact info
            if (currentContactDocID) {
                await updateDoc(
                    doc(db, "EmployeeContact", currentContactDocID),
                    newContact
                );
            } else {
                const newContactDoc = await addDoc(
                    contactCollection,
                    newContact
                );

                currentContactDocID = newContactDoc.id;
            }

            currentUserInfo.Name = newName;
            currentUserInfo.Hours = newHours;
            currentContactInfo = newContact;

            sessionStorage.setItem("Name", newName);

            displayMyInformation();
            editMyInfoBtn.style.display = "inline-block";

            alert("Your information was updated!");

        } catch (error) {
            console.error("Error updating information:", error);
            alert("Could not update your information: " + error.message);
        }
    });
}

// Open editing mode
editMyInfoBtn.addEventListener("click", () => {
    editMyInfoBtn.style.display = "none";
    editMyInformation();
});

const editMyPassBtn = document.getElementById("editMyPass");

//change password
const changePasswordForm = document.getElementById("changePasswordForm");

if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        try {
            const currentPassword =
                document.getElementById("currentPassword").value;

            const newPassword =
                document.getElementById("newPassword").value;

            const confirmPassword =
                document.getElementById("confirmPassword").value;

            // get the current user
            const authenticatedUser = auth.currentUser;

            if (!authenticatedUser) {
                alert("You are not logged in. Please log in again.");
                return;
            }

            if (!currentPassword || !newPassword || !confirmPassword) {
                alert("Please complete all password fields.");
                return;
            }

            if (newPassword !== confirmPassword) {
                alert("Your new passwords do not match.");
                return;
            }

            if (newPassword.length < 6) {
                alert("Your new password must be at least 6 characters.");
                return;
            }

            //verify password
            const credential = EmailAuthProvider.credential(
                authenticatedUser.email,
                currentPassword
            );

            await reauthenticateWithCredential(
                authenticatedUser,
                credential
            );

            // update the password
            await updatePassword(authenticatedUser, newPassword);

            changePasswordForm.reset();

            alert("Your password has been successfully updated!");

        } catch (error) {
            console.error("Password update error:", error);

            if (error.code === "auth/wrong-password" ||
                error.code === "auth/invalid-credential") {
                alert("Your current password is incorrect.");
            } else if (error.code === "auth/weak-password") {
                alert("Your new password is too weak.");
            } else if (error.code === "auth/requires-recent-login") {
                alert("Please log out and log back in before changing your password.");
            } else {
                alert("Unable to update password: " + error.message);
            }
        }

        hideForm("changePassDiv");
    });
}

const changePassDiv = document.getElementById("changePassDiv");

// Show or hide the password form
editMyPassBtn.addEventListener("click", () => {
    if (changePassDiv.style.display === "none") {
        showForm("changePassDiv");
    } else {
        hideForm("changePassDiv");
    }
});

document.getElementById("cancelPasswordUpdate")
    .addEventListener("click", () => {
        changePasswordForm.reset();
        hideForm("changePassDiv");
    });

function displayEmployeeAvailability(card, records = []) {
    const availabilitySection = document.createElement("details");
    availabilitySection.className = "employeeAvailability";

    const summary = document.createElement("summary");
    summary.textContent = "Availability";

    const content = document.createElement("div");
    content.className = "employeeAvailabilityContent";

    availabilitySection.append(summary, content);

    const now = new Date();

    const currentRecords = records
        .filter(record =>
            record.StartDate &&
            record.StartDate.toDate() <= now
        )
        .sort((a, b) =>
            b.StartDate.toMillis() - a.StartDate.toMillis()
        );

    const futureRecords = records
        .filter(record =>
            record.StartDate &&
            record.StartDate.toDate() > now
        )
        .sort((a, b) =>
            a.StartDate.toMillis() - b.StartDate.toMillis()
        );

    // Current availability
    const currentHeading = document.createElement("h6");
    currentHeading.textContent = "Current Availability";
    content.appendChild(currentHeading);

    if (currentRecords.length > 0) {
        const currentRecord = currentRecords[0];

        const effectiveDate = document.createElement("p");
        effectiveDate.textContent =
            `Effective: ${currentRecord.StartDate.toDate().toLocaleDateString()}`;

        content.appendChild(effectiveDate);

        displayDayTimes(content, currentRecord.DayTimeAvail);
    } else {
        const message = document.createElement("p");
        message.textContent = "No current availability submitted.";
        content.appendChild(message);
    }

    // Future approved availability changes
    const futureHeading = document.createElement("h6");
    futureHeading.textContent = "Future Availability Changes";
    content.appendChild(futureHeading);

    if (futureRecords.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No upcoming availability changes.";
        content.appendChild(message);
    }

    futureRecords.forEach(record => {
        const futureCard = document.createElement("div");
        futureCard.className = "employeeFutureAvailability";

        const effectiveDate = document.createElement("p");
        effectiveDate.textContent =
            `Effective: ${record.StartDate.toDate().toLocaleDateString()}`;

        futureCard.appendChild(effectiveDate);

        displayDayTimes(futureCard, record.DayTimeAvail);

        content.appendChild(futureCard);
    });

    card.appendChild(availabilitySection);
}

//load list of employees
async function loadEmployeeDirectory() {
    const container = document.getElementById("employeeDirectory");

    const [usersSnapshot, contactsSnapshot, availabilitySnapshot] =
    await Promise.all([
        getDocs(userCollection),
        getDocs(contactCollection),
        getDocs(availabilityCollection)
    ]);

    // match doc ids
    const contactsByUserID = new Map();

    // get the right availability by useID
    const availabilityByUserID = new Map();

    availabilitySnapshot.docs.forEach(availabilityDoc => {
        const record = availabilityDoc.data();
        const linkedUserID = getLinkedUserID(record.id);

        if (!linkedUserID) return;

        if (!availabilityByUserID.has(linkedUserID)) {
            availabilityByUserID.set(linkedUserID, []);
        }

        availabilityByUserID.get(linkedUserID).push(record);
    });

    contactsSnapshot.docs.forEach(contactDoc => {
        const contact = contactDoc.data();
        const linkedUserID = getLinkedUserID(contact.id);

        if (linkedUserID) {
            if (!contactsByUserID.has(linkedUserID)) {
                contactsByUserID.set(linkedUserID, contact);
            }
        }
    });

    container.innerHTML = "";

    let displayedEmployees = 0;
    
    // sort employees (alphabetical - first name)
    const sortedUsers = usersSnapshot.docs
        .filter(userDoc => userDoc.id !== currentUserDocID)
        .sort((a, b) => {
            const nameA = a.data().Name || "";
            const nameB = b.data().Name || "";
    
            return nameA.localeCompare(nameB, undefined, {
                sensitivity: "base"
            });
        });
    
    sortedUsers.forEach(userDoc => {
        const employee = userDoc.data();

        // don't display user in employee list
        if (userDoc.id === currentUserDocID) {
            return;
        }

        const contact = contactsByUserID.get(userDoc.id) || {};

        const card = document.createElement("div");
        card.className = "employeeInfo";

        const header = document.createElement("div");
        header.className = "employeeInfoHeader";

        const heading = document.createElement("h5");
        heading.textContent = employee.Name || "Unnamed Employee";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "deleteEmployeeBtn";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete employee";

        deleteButton.addEventListener("click", async (event) => {
            event.stopPropagation();

            const confirmed = confirm(
                `Are you sure you want to permanently delete ${employee.Name}? ` +
                "Their contact information, availability, requests, and " +
                "scheduled shift assignments will also be removed."
            );

            if (!confirmed) return;

            try {
                deleteButton.disabled = true;
        
                await deleteEmployee(userDoc.id);
        
                alert("Employee successfully deleted.");
        
                await loadEmployeeDirectory();
        
            } catch (error) {
                console.error(error);
        
                alert("There was a problem deleting this employee.");
        
                deleteButton.disabled = false;
            }
        });

        header.append(heading, deleteButton);

        const details = document.createElement("div");

        const fields = [
            ["Title", employee.Title],
            ["Email", contact.Email],
            ["Phone", contact.PhoneNumber],
            ["Address", contact.Address],
            ["Weekly Hours", employee.Hours]
        ];

        fields.forEach(([label, value]) => {
            const paragraph = document.createElement("p");
            const strong = document.createElement("strong");

            strong.textContent = `${label}: `;

            paragraph.append(
                strong,
                document.createTextNode(value || "Not provided")
            );

            details.appendChild(paragraph);
        });

        card.append(header, details);

        // Get employee's approved availability
        const employeeAvailability =
            availabilityByUserID.get(userDoc.id) || [];

        // availability section
        displayEmployeeAvailability(card, employeeAvailability);

        container.appendChild(card);

        displayedEmployees++;
    });

    if (displayedEmployees === 0) {
        container.textContent = "No other employees were found.";
    }
}

//availability

function createAvailabilityInputs() {
    const container = document.getElementById("availabilityDays");

    container.innerHTML = "";

    weekdays.forEach(day => {
        const row = document.createElement("div");
        row.className = "availabilityDay";

        row.innerHTML = `
            <label>
                <input type="checkbox" id="${day}Available">
                ${day}
            </label>

            <div>
                <label for="${day}Start">Start</label>
                <input type="time" id="${day}Start" disabled>
            </div>

            <div>
                <label for="${day}End">End</label>
                <input type="time" id="${day}End" disabled>
            </div>
        `;

        container.appendChild(row);

        const checkbox = row.querySelector(`#${day}Available`);
        const startInput = row.querySelector(`#${day}Start`);
        const endInput = row.querySelector(`#${day}End`);

        checkbox.addEventListener("change", () => {
            startInput.disabled = !checkbox.checked;
            endInput.disabled = !checkbox.checked;

            if (!checkbox.checked) {
                startInput.value = "";
                endInput.value = "";
            }
        });
    });

    //must go into affect 2 weeks out
    document.getElementById("availabilityStartDate").min = getMinimumRequestDate();
}

function formatDateForInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

//display availability
function displayAvailability() {
    const currentContainer =
        document.getElementById("currentAvailability");

    const futureContainer =
        document.getElementById("futureAvailability");

    const now = new Date();

    //get active availability
    const currentRecords = availabilityRecords
        .filter(record =>
            record.StartDate &&
            record.StartDate.toDate() <= now
        )
        .sort((a, b) =>
            b.StartDate.toMillis() - a.StartDate.toMillis()
        );

    const currentRecord = currentRecords[0];

    // get availability changes
    const futureRecords = availabilityRecords
        .filter(record =>
            record.StartDate &&
            record.StartDate.toDate() > now
        )
        .sort((a, b) =>
            a.StartDate.toMillis() - b.StartDate.toMillis()
        );

    // display current availability
    currentContainer.innerHTML = "";

    if (currentRecord) {
        const effectiveDate = document.createElement("p");
        effectiveDate.textContent =
            `Effective: ${currentRecord.StartDate.toDate().toLocaleDateString()}`;

        currentContainer.appendChild(effectiveDate);

        displayDayTimes(currentContainer, currentRecord.DayTimeAvail);
    } else {
        currentContainer.textContent =
            "You have not submitted availability yet.";
    }

    // display future availability
    futureContainer.innerHTML = "";

    if (futureRecords.length === 0) {
        futureContainer.textContent =
            "No scheduled availability changes.";
    }

    futureRecords.forEach(record => {
        const card = document.createElement("div");
        card.className = "futureAvailabilityCard";

        const date = document.createElement("p");
        date.textContent =
            `Effective: ${record.StartDate.toDate().toLocaleDateString()}`;

        card.appendChild(date);

        displayDayTimes(card, record.DayTimeAvail);

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.id = "cancelAvailChange";
        cancelButton.textContent = "Cancel Change";
        cancelButton.className = "btn btn-sm";

        cancelButton.addEventListener("click", () => {
            cancelFutureAvailability(record);
        });

        card.appendChild(cancelButton);

        futureContainer.appendChild(card);
    });
}

//display shift times in availability sections
function displayDayTimes(container, dayTimeAvail = {}) {
    weekdays.forEach(day => {
        const paragraph = document.createElement("p");
        const times = dayTimeAvail?.[day];

        paragraph.textContent = times
            ? `${day}: ${formatShiftTime(times.StartTime)} – ${formatShiftTime(times.EndTime)}`
            : `${day}: Unavailable`;

        container.appendChild(paragraph);
    });
}

//edit availability
const editAvailabilityBtn = document.getElementById("editAvailability");
const availabilityForm = document.getElementById("availabilityForm");

editAvailabilityBtn.addEventListener("click", () => {
    // fill info w/ current availbility
    const now = new Date();

    const currentRecord = availabilityRecords
        .filter(record =>
            record.StartDate &&
            record.StartDate.toDate() <= now
        )
        .sort((a, b) =>
            b.StartDate.toMillis() - a.StartDate.toMillis()
        )[0];

    const existingDays = currentRecord?.DayTimeAvail || {};

    weekdays.forEach(day => {
        const times = existingDays[day];

        const checkbox = document.getElementById(`${day}Available`);
        const start = document.getElementById(`${day}Start`);
        const end = document.getElementById(`${day}End`);

        checkbox.checked = Boolean(times);
        start.disabled = !times;
        end.disabled = !times;

        start.value = times?.StartTime || "";
        end.value = times?.EndTime || "";
    });

    document.getElementById("availabilityStartDate").min = getMinimumRequestDate();

    availabilityForm.style.display = "block";
    editAvailabilityBtn.style.display = "none";
});

document.getElementById("cancelAvailabilityEdit")
    .addEventListener("click", () => {
        availabilityForm.style.display = "none";
        editAvailabilityBtn.style.display = "block";
    });


//save availability
availabilityForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
        const selectedDate =
            document.getElementById("availabilityStartDate").value;

        if (!selectedDate) {
            alert("Please select an effective date.");
            return;
        }

        if (!isRequestDateValid(selectedDate)) {
            alert("Your availability must start at least 14 days from today.");
            return;
        }
        
        const [year, month, day] = selectedDate.split("-").map(Number);
        
        const effectiveDate = new Date(year, month - 1, day);
        effectiveDate.setHours(0, 0, 0, 0);

        const dayTimeAvail = {};

        for (const weekday of weekdays) {
            const available =
                document.getElementById(`${weekday}Available`).checked;

            if (!available) continue;

            const startTime =
                document.getElementById(`${weekday}Start`).value;

            const endTime =
                document.getElementById(`${weekday}End`).value;

            if (!startTime || !endTime) {
                alert(`Please enter both times for ${weekday}.`);
                return;
            }

            if (startTime >= endTime) {
                alert(`The end time for ${weekday} must be after the start time.`);
                return;
            }

            dayTimeAvail[weekday] = {
                StartTime: startTime,
                EndTime: endTime
            };
        }

        if (Object.keys(dayTimeAvail).length === 0) {
            alert("Please select at least one available day.");
            return;
        }

        const availabilityRequest = {
            reqType: "availabilityChange",
            Status: "Pending",
            UserID: currentUserDocID,
            Name: currentUserInfo.Name || sessionStorage.getItem("Name") || "",
            StartDate: Timestamp.fromDate(effectiveDate),
            DayTimeAvail: dayTimeAvail,
            submittedAt: new Date()
        };
        
        // Submit a request instead of changing active availability
        await addDoc(
            collection(db, "Requests"),
            availabilityRequest
        );
        
        availabilityForm.reset();
        availabilityForm.style.display = "none";
        editAvailabilityBtn.style.display = "block";
        
        alert("Your availability change has been submitted for manager approval.");

    } catch (error) {
        console.error("Availability update error:", error);
        alert("There was a problem saving your availability.");
    }
});

async function cancelFutureAvailability(record) {
    const startDate = record.StartDate.toDate();

    if (startDate <= new Date()) {
        alert("Only future availability changes can be cancelled.");
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to cancel this future availability change?"
    );

    if (!confirmed) return;

    try {
        await deleteDoc(doc(db, "availability", record.docID));

        const index = availabilityRecords.findIndex(
            item => item.docID === record.docID
        );

        if (index !== -1) {
            availabilityRecords.splice(index, 1);
        }

        displayAvailability();

        alert("Future availability change cancelled!");
    } catch (error) {
        console.error("Error cancelling availability:", error);
        alert("Unable to cancel this availability change.");
    }
}

loadDashboard();
