//employee interactions with requests and req display

import { db } from "./firebase.js";
import {collection, doc, setDoc, getDocs, getDoc, where, query, addDoc, deleteDoc, writeBatch} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { loadOpenShifts } from "./calendar.js";
import { formatShiftTime, timeToMinutes, weekdays, getMinimumRequestDate, isRequestDateValid } from "./utilities.js";
import { ManagerloadShiftRequests } from "./managerRequest.js";

const currentUserID = sessionStorage.getItem("userID");
const currentUserName = sessionStorage.getItem("Name");
const currentTitle = sessionStorage.getItem("Title");

//format how the timeOff reqs are displayed
function formatRequestDate(dateString) {
    if (!dateString) return "N/A";

    const [year, month, day] = dateString.split("-");

    return `${month}/${day}/${year}`;
}

export async function loadUserRequests() {

    const currentUserID = sessionStorage.getItem("userID");

    if (!currentUserID) {
        console.error("No logged-in user found.");
        return;
    }

    const pendingDiv = document.getElementById("pendingReqs");
    const approvedDiv = document.getElementById("approvedReqs");
    const deniedDiv = document.getElementById("deniedReqs");

    pendingDiv.innerHTML = "";
    approvedDiv.innerHTML = "";
    deniedDiv.innerHTML = "";

    try {
        if(currentTitle === "Manager") {
            await ManagerloadShiftRequests();

        } else if(currentTitle === "Associate") {
            const requestsQuery = query(
            collection(db, "Requests"),
            where("UserID", "==", currentUserID)
        );

        const snapshot = await getDocs(requestsQuery);

        if (snapshot.empty) {
            pendingDiv.textContent = "You have no requests yet.";
            return;
        }

        let approvedCount = 0;
        let deniedCount = 0;

        const sortedRequests = [...snapshot.docs].sort((a, b) => {
            const aTime = a.data().submittedAt?.toMillis() ?? 0;
            const bTime = b.data().submittedAt?.toMillis() ?? 0;
            return bTime - aTime; // newest first
        });

        sortedRequests.forEach((requestDoc) => {
            const request = requestDoc.data();

            // Keep every Pending request, but only the 3 newest Approved
            // and 3 newest Denied requests.
            if (request.Status === "Approved") {
                if (approvedCount >= 3) return;
                approvedCount++;
            } else if (request.Status === "Denied") {
                if (deniedCount >= 3) return;
                deniedCount++;
            }

            const requestCard = document.createElement("div");
            requestCard.classList.add("request-card");

            if (request.reqType === "dropShift") {
                const heading = document.createElement("p");
                heading.textContent = "Drop Shift";

                const dates = document.createElement("p");
                dates.textContent = "Date: " + (request.Date || "N/A");

                const times = document.createElement("p");
                times.textContent =
                    "Time: " +
                    (formatShiftTime(request.StartTime) || "N/A") +
                    " to " +
                    (formatShiftTime(request.EndTime) || "N/A");

                requestCard.appendChild(heading);
                requestCard.appendChild(dates);
                requestCard.appendChild(times);
            
            } else if (request.reqType === "pickupShift") {
                const heading = document.createElement("p");
                heading.textContent = "Pickup Shift";

                const dates = document.createElement("p");
                dates.textContent = "Date: " + (request.Date || "N/A");

                const times = document.createElement("p");
                times.textContent =
                    "Time: " +
                    (formatShiftTime(request.StartTime) || "N/A") +
                    " to " +
                    (formatShiftTime(request.EndTime) || "N/A");

                requestCard.appendChild(heading);
                requestCard.appendChild(dates);
                requestCard.appendChild(times);
            
            } else if (request.reqType === "availabilityChange"){
                const heading = document.createElement("p");
                heading.textContent = "Availability Change Request";
                requestCard.appendChild(heading);

                const effectiveDate = document.createElement("p");

                const date = request.StartDate?.toDate
                    ? request.StartDate.toDate()
                    : new Date(request.StartDate);

                effectiveDate.textContent =
                    `Effective date: ${date.toLocaleDateString()}`;

                requestCard.appendChild(effectiveDate);

                const dayTimeAvail = request.DayTimeAvail || {};

                weekdays.forEach(day => {
                    const paragraph = document.createElement("p");
                    const times = dayTimeAvail[day];

                    paragraph.textContent = times
                        ? `${day}: ${formatShiftTime(times.StartTime)} – ${formatShiftTime(times.EndTime)}`
                        : `${day}: Unavailable`;

                    requestCard.appendChild(paragraph);
                });

            } else {
                const leaveType = document.createElement("p");
                leaveType.textContent =
                    "Leave type: " + (request.leaveType || "N/A");
            
                const dates = document.createElement("p");
                dates.textContent =
                    "Date: " +
                    formatRequestDate(request.startDate) +
                    (request.endDate && request.endDate !== request.startDate
                        ? " to " + formatRequestDate(request.endDate)
                        : "");
                
                const times = document.createElement("p");
                if (!request.StartTime && !request.EndTime){
                    times.textContent = "Time: All Day"
                } else {
                    times.textContent =
                    "Time: " + (formatShiftTime(request.StartTime) || "N/A") +
                    " to " + (formatShiftTime(request.EndTime) || "N/A");
                }
            
                requestCard.appendChild(leaveType);
                requestCard.appendChild(dates);
                requestCard.appendChild(times);
            }

            if (request.Status === "Pending") {
                pendingDiv.appendChild(requestCard);
            } else if (request.Status === "Approved") {
                approvedDiv.appendChild(requestCard);
            } else if (request.Status === "Denied") {
                deniedDiv.appendChild(requestCard);
            }
        });

        if (!pendingDiv.hasChildNodes()) {
            pendingDiv.textContent = "No pending requests.";
        }

        if (!approvedDiv.hasChildNodes()) {
            approvedDiv.textContent = "No approved requests.";
        }

        if (!deniedDiv.hasChildNodes()) {
            deniedDiv.textContent = "No denied requests.";
        } 

        }

  

    } catch (error) {
        console.error("Error loading requests:", error);
    }
}


const reqTimeOffForm = document.getElementById("reqTimeOffForm");

const startDateInput = document.getElementById("startDate");
const endDateInput = document.getElementById("endDate");

startDateInput.min = getMinimumRequestDate();
endDateInput.min = getMinimumRequestDate();

startDateInput.addEventListener("change", () => {
    endDateInput.min = startDateInput.value || getMinimumRequestDate();

    if (endDateInput.value && endDateInput.value < endDateInput.min) {
        endDateInput.value = "";
    }
});

//time off
reqTimeOffForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const currentUserID = sessionStorage.getItem("userID");
    if (!currentUserID) {
        alert("You must be logged in to submit a time-off request.");
        return;
    }

    const leaveType = document.getElementById("leaveType").value.trim();
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;
    const startTime = document.getElementById("startTime").value;
    const endTime = document.getElementById("endTime").value;

    if ((startTime && !endTime) || (!startTime && endTime)) {
        alert("Please enter both a start time and an end time, or leave both blank for full-day time off.");
        return;
    }

    if (!isRequestDateValid(startDate)) {
        alert("Time-off requests must be submitted at least 14 days in advance.");
        return;
    }
    
    if (endDate < startDate) {
        alert("The end date cannot be before the start date.");
        return;
    }

    try {
        // make a new doc
        const requestRef = doc(collection(db, "Requests"));
    
        await setDoc(requestRef, {
            Status: "Pending",
            reqType: "timeOff",
            UserID: currentUserID,
            Name: currentUserName || "",
            leaveType: leaveType,
            startDate: startDate,
            endDate: endDate,
            StartTime: startTime || "",
            EndTime: endTime || "",
            submittedAt: new Date()
        });
    
        alert("request submitted successfully!");
        reqTimeOffForm.reset();
        reqTimeOffForm.style.display = "none";
        await loadUserRequests();
    
    } catch (error) {
        alert("Failed to add user: " + error.message);
    }
});

//drop shift
const dropShiftForm = document.getElementById("reqDropShiftForm");
const assignedShiftsDiv = document.getElementById("myAssignedShifts");

const showDropShiftButton = document.getElementById("showDropShiftForm");
const showTimeOffButton = document.getElementById("showTimeOffForm");
const cancelDropShiftButton = document.getElementById("cancelDropShift");
const cancelTimeOffButton = document.getElementById("cancelTimeOff");

let employeeShifts = [];

showDropShiftButton.addEventListener("click", async () => {
    document.getElementById("reqTimeOffForm").style.display = "none";
    dropShiftForm.style.display = "block";

    await loadEmployeeShifts();
});

showTimeOffButton.addEventListener("click", async () => {
    document.getElementById("reqDropShiftForm").style.display = "none";
    reqTimeOffForm.style.display = "block";

    await loadEmployeeShifts();
});

cancelDropShiftButton.addEventListener("click", () => {
    dropShiftForm.style.display = "none";
    dropShiftForm.reset();
});

cancelTimeOffButton.addEventListener("click", () => {
    reqTimeOffForm.style.display = "none";
    reqTimeOffForm.reset();
});

// Convert MM/DD/YYYY into a date
function parseShiftDate(dateString) {
    const [month, day, year] = dateString.split("/").map(Number);
    return new Date(year, month - 1, day);
}

function isPastShift(dateString, endTime) {
    const shiftDate = parseShiftDate(dateString);
    const now = new Date();

    if (shiftDate.toDateString() !== now.toDateString()) {
        return shiftDate < new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate()
        );
    }

    const shiftEndMinutes = timeToMinutes(endTime);

    if (!shiftEndMinutes) return false;

    const shiftEnd = new Date(shiftDate);
    shiftEnd.setHours(Math.floor(shiftEndMinutes / 60), shiftEndMinutes % 60, 0, 0);

    return shiftEnd <= now;
}

async function loadEmployeeShifts() {
    const userID = sessionStorage.getItem("userID");

    assignedShiftsDiv.innerHTML = "Loading your shifts...";
    employeeShifts = [];

    if (!userID) {
        assignedShiftsDiv.textContent = "You must be logged in.";
        return;
    }

    try {
        const scheduleSnapshot = await getDocs(
            collection(db, "schedule")
        );

        const employeeRef = doc(db, "userInfo", userID);

        // get pending drop reqs
        const requestsSnapshot = await getDocs(
            query(
                collection(db, "Requests"),
                where("UserID", "==", userID)
            )
        );

        //store for exclusion
        const pendingDropShiftKeys = new Set();

        requestsSnapshot.forEach((requestDoc) => {
            const request = requestDoc.data();

            if (
                request.reqType === "dropShift" &&
                (request.Status === "Pending" || request.Status === "Approved") &&
                request.shiftID?.path
            ) {
                pendingDropShiftKeys.add(
                    `${request.Date}_${request.shiftID.path}`
                );
            }
        });

        for (const scheduleDoc of scheduleSnapshot.docs) {
            const scheduleData = scheduleDoc.data();

            // The scheduleID represents the Sunday of that schedule week.
            const weekStart = scheduleData.scheduleID || scheduleDoc.id;

            const weekDate = new Date(weekStart + "T12:00:00");

            if (Number.isNaN(weekDate.getTime())) {
                continue;
            }

            const weeklySchedule = scheduleData.schedule || {};

            for (let dayIndex = 0; dayIndex < weekdays.length; dayIndex++) {
                const weekday = weekdays[dayIndex];

                const dayShifts = weeklySchedule[weekday] || {};

                for (const [slotName, slot] of Object.entries(dayShifts)) {
                    if (!slot?.Associate || !slot?.ShiftID) {
                        continue;
                    }

                    // Only show shifts assigned to this employee
                    if (slot.Associate.path !== employeeRef.path) {
                        continue;
                    }

                    if (slot.Associate.path !== employeeRef.path) {
                        continue;
                    }

                    const shiftSnapshot = await getDoc(slot.ShiftID);

                    if (!shiftSnapshot.exists()) {
                        continue;
                    }

                    const shiftData = shiftSnapshot.data();

                    const shiftDate = new Date(weekDate);
                    shiftDate.setDate(weekDate.getDate() + dayIndex);

                    const dateString =
                        String(shiftDate.getMonth() + 1).padStart(2, "0") + "/" +
                        String(shiftDate.getDate()).padStart(2, "0") + "/" +
                        shiftDate.getFullYear();

                    employeeShifts.push({
                        date: dateString,
                        weekday: weekday,
                        startTime: shiftData.ShiftTime?.StartTime || "",
                        endTime: shiftData.ShiftTime?.EndTime || "",
                        shiftRef: slot.ShiftID,
                        scheduleID: scheduleDoc.id,
                        slotName: slotName
                    });
                }
            }
        }

        employeeShifts = employeeShifts.filter((shift) => {

            const shiftKey = `${shift.date}_${shift.shiftRef.path}`;

            const alreadyPending = pendingDropShiftKeys.has(shiftKey);

            const alreadyPassed = isPastShift(
                shift.date,
                shift.endTime
            );

            return !alreadyPending && !alreadyPassed;
        });

        displayEmployeeShifts();

    } catch (error) {
        console.error("Error loading employee shifts:", error);
        assignedShiftsDiv.textContent =
            "Unable to load your assigned shifts.";
    }
}


//add check to only display shifts that are already requested to be dropped
function displayEmployeeShifts() {
    assignedShiftsDiv.innerHTML = "";

    if (employeeShifts.length === 0) {
        assignedShiftsDiv.textContent =
            "You currently have no assigned shifts to drop.";
        return;
    }

    employeeShifts.forEach((shift, index) => {
        const label = document.createElement("label");
        label.classList.add("drop-shift-option");

        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "selectedDropShift";
        radio.value = index;
        radio.required = true;

        const details = document.createElement("span");
        details.textContent =
            `${shift.weekday}, ${shift.date} — ` +
            `${formatShiftTime(shift.startTime)} to ${formatShiftTime(shift.endTime)}`;

        label.appendChild(radio);
        label.appendChild(details);

        assignedShiftsDiv.appendChild(label);
    });
}

dropShiftForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const userID = sessionStorage.getItem("userID");
    const userName = sessionStorage.getItem("Name");

    if (!userID) {
        alert("You must be logged in to submit a drop request.");
        return;
    }

    const selected = document.querySelector(
        'input[name="selectedDropShift"]:checked'
    );

    if (!selected) {
        alert("Please select a shift to drop.");
        return;
    }

    const selectedShift = employeeShifts[Number(selected.value)];

    if (!selectedShift) {
        alert("That shift could not be found. Please try again.");
        return;
    }

    try {
        // Check whether this shift is already in OpenShifts
        const existingOpenShift = await getDocs(
            query(
                collection(db, "OpenShifts"),
                where("Date", "==", selectedShift.date),
                where("shiftID", "==", selectedShift.shiftRef)
            )
        );
    
        // Create references for the new docs
        const requestRef = doc(collection(db, "Requests")); //appears on home page 
    
        const batch = writeBatch(db);
    
        // Save the employee's drop request
        batch.set(requestRef, {
            reqType: "dropShift",
            UserID: userID,
            Name: userName || "",
            Status: "Pending",
            shiftID: selectedShift.shiftRef,
            Date: selectedShift.date,
            StartTime: selectedShift.startTime,
            EndTime: selectedShift.endTime,
            submittedAt: new Date()
        });

        // Save both changes together.
        await batch.commit();
    
        alert("Your drop request was submitted! The shift is now available in Open Shifts.");
    
        dropShiftForm.reset();
        dropShiftForm.style.display = "none";
    
        await loadUserRequests();
        await loadOpenShifts();
    
    } catch (error) {
        console.error("Error submitting drop request:", error);
        alert("Unable to submit your drop request.");
    }
});

// THIS IS FOR THE PICKUP SHIFT FUNCTIONALITY 
const container = document.getElementById("shiftList");
container.addEventListener("click", async function(event) {

 const button = event.target.closest(".PickUpButton");
    if (!button) return;

        const date = button.dataset.date;
        const startTime = button.dataset.start;
        const endTime = button.dataset.end;
        const openShiftId = button.dataset.openShiftId;
        const shiftId = button.dataset.shiftId;

        const snapshot = await getDocs(collection(db, "Requests"));

        //if the requeest is already in the database, don't submit request
         for (const requestDoc of snapshot.docs) {
            const request = requestDoc.data();
                if (request.Date === date && request.StartTime === startTime && request.EndTime === endTime &&
                    request.Status === "Pending" && request.reqType === "pickupShift") {
                    alert("Shift was already requested");
                    return; 
                }
         }

        try {

            await addDoc(collection(db, "Requests"), {
                reqType: "pickupShift",
                UserID: currentUserID,
                Name: currentUserName,
                Date: date,
                StartTime: startTime,
                EndTime: endTime,
                Status: "Pending", 
                shiftID: doc(db, "shifts", shiftId),
                submittedAt: new Date()
            });

            //delete the shift from openshifts so someone else can't pick it up
            await deleteDoc(doc(db, "OpenShifts", openShiftId));

            button.closest(".shiftInfo").remove();

            alert("Pickup request submitted!");

            button.disabled = true;
            button.textContent = "Requested";

            await loadUserRequests();
            await loadOpenShifts();

        } catch (error) {

            console.error("Error submitting pickup request:", error);
            alert("Unable to submit pickup request.");

        }
});

loadOpenShifts();
loadUserRequests();
