//draw different claendars and shifts

import { db } from "./firebase.js";
import {collection, getDocs, getDoc, setDoc, doc, runTransaction, addDoc, where, query} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { initializeShiftManagement, handleShiftEditSubmit } from "./shiftManagement.js";
import { loadCalendarEvents, loadOpenShifts } from "./calendar.js";

let scheduleMode = false;
let shiftMode = false;
let availableShifts = [];
let pendingAssignments = [];

const createScheduleBtn = document.getElementById("createScheduleBtn");
const exitScheduleBtn = document.getElementById("exitScheduleMode");
const scheduleControls = document.getElementById("scheduleModeControls");
const showCreateShiftsBtn = document.getElementById("showCreateShifts");
const shiftsForm = document.getElementById("shiftsbtn");
const shiftManagementPanel = document.getElementById("shiftManagementPanel");
const createNewShiftBtn = document.getElementById("createNewShiftBtn");
const postShiftButton = document.getElementById("postShiftButton");
const OpenShiftsForm = document.getElementById("openShiftsbtn");
const exitShiftManagementBtn = document.getElementById("exitShiftManagement");
const showEmployeeAssignmentsToggle = document.getElementById("showEmployeeAssignments");

let savedAssignments = new Map();
let calendarViewRequestId = 0;

function getShiftKey(shiftID, date) {
    return `${date.format("YYYY-MM-DD")}|${shiftID}`;
}

async function loadSavedAssignments() {
    const snapshot = await getDocs(collection(db, "schedule"));

    const weekdayOffsets = {
        Sunday: 0,
        Monday: 1,
        Tuesday: 2,
        Wednesday: 3,
        Thursday: 4,
        Friday: 5,
        Saturday: 6
    };

    // get shift assignments and employees
    const assignmentsToLoad = [];
    const employeeRefs = new Map();

    for (const scheduleDoc of snapshot.docs) {
        const scheduleData = scheduleDoc.data();
        const weeklySchedule = scheduleData.schedule || {};

        const weekStart = moment(
            scheduleData.scheduleID || scheduleDoc.id,
            "YYYY-MM-DD",
            true
        );

        if (!weekStart.isValid()) continue;

        for (const [dayName, offset] of Object.entries(weekdayOffsets)) {
            const daySchedule = weeklySchedule[dayName] || {};
            const shiftDate = weekStart.clone().add(offset, "days");

            for (const slot of Object.values(daySchedule)) {
                if (!slot?.ShiftID || !slot?.Associate) continue;

                const employeeRef = slot.Associate;

                assignmentsToLoad.push({
                    shiftID: slot.ShiftID.id,
                    date: shiftDate.clone(),
                    employeeID: employeeRef.id,
                    employeePath: employeeRef.path
                });

                // no duplicate employees
                employeeRefs.set(employeeRef.path, employeeRef);
            }
        }
    }

    const employeeResults = await Promise.all(
        Array.from(employeeRefs.entries()).map(async ([path, ref]) => {
            const employeeDoc = await getDoc(ref);

            return {
                path,
                name: employeeDoc.exists()
                    ? employeeDoc.data().Name || "Unknown Employee"
                    : null
            };
        })
    );

    const employeeNames = new Map(
        employeeResults.map(employee => [
            employee.path,
            employee.name
        ])
    );

    // make map after all needed info is read
    const newAssignments = new Map();

    assignmentsToLoad.forEach(assignment => {
        const employeeName = employeeNames.get(assignment.employeePath);

        if (!employeeName) return;

        newAssignments.set(
            getShiftKey(assignment.shiftID, assignment.date),
            {
                employeeID: assignment.employeeID,
                employeeName
            }
        );
    });

    savedAssignments = newAssignments;
}

// used in doc ids
const weekdays = {
    Sunday: "Sun",
    Monday: "Mon",
    Tuesday: "Tue",
    Wednesday: "Wed",
    Thursday: "Thu",
    Friday: "Fri",
    Saturday: "Sat"
};

const shiftTypes = {
    Morning: "M",
    Evening: "E",
    Night: "N"
};

//shifts and scheduling open separately and display slightly differently 
function closeOtherPanel(panelToKeepOpen) {
    const shiftsForm = document.getElementById("shiftsbtn");
    const shiftManagementPanel = document.getElementById("shiftManagementPanel");
    const schedulePanel = document.getElementById("scheduleModeControls");

    if (panelToKeepOpen === "shift") {
        if (schedulePanel) {
            schedulePanel.style.display = "none";
        }
    } else if (panelToKeepOpen === "schedule") {
        if (shiftsForm) {
            shiftsForm.style.display = "none";
        }

        if (shiftManagementPanel) {
            shiftManagementPanel.style.display = "none";
        }
    }
}

function hideForm() {
    if (shiftsForm) {
        shiftsForm.style.display = "none";
        document.getElementById("shiftTypeSection").style.display = "";
        document.getElementById("shiftQuantitySection").style.display = "";
        document.getElementById("shiftDaysSection").style.display = "";
        shiftsForm.reset();
    }

    if (OpenShiftsForm) {
        OpenShiftsForm.style.display = "none";
        OpenShiftsForm.reset();
    }
    
    document.getElementById("shiftType").disabled = false;

    if(document.getElementById("shiftQuantity")){
        document.getElementById("shiftQuantity").disabled = false; 
    } else {
        return;
    }

    document.querySelectorAll('input[name="shiftDays"]').forEach(checkbox => {
        checkbox.disabled = false;
    });

    if (shiftsForm) {
        shiftsForm.querySelector('button[type="submit"]').textContent =
            "Save Shifts";
    }
}

window.hideForm = hideForm;


//save shifts
if (shiftsForm) {
    shiftsForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const startTime = document.getElementById("startTime").value;
        const endTime = document.getElementById("endTime").value;
        const startDate = document.getElementById("shiftStartDate").value;
        const endDate = document.getElementById("shiftEndDate").value;

        const editHandled = await handleShiftEditSubmit({
            startTime,
            endTime,
            startDate,
            endDate
        });

        if (editHandled) {
            return;
        }

        const shiftType = document.getElementById("shiftType").value;
        if (document.getElementById("shiftQuantity")){
            const shiftQuantity = Number(
                document.getElementById("shiftQuantity").value
            );
        }

        // get selected days
        const shiftDays = Array.from(
            document.querySelectorAll('input[name="shiftDays"]:checked')
        ).map(checkbox => checkbox.value);

        if (
            !shiftType ||
            !startTime ||
            !endTime ||
            !startDate ||
            shiftDays.length === 0
        ) {
            alert("Please complete all required shift fields and select at least one day.");
            return;
        }
        
        if (endDate && endDate < startDate) {
            alert("The end date can't be before the start date.");
            return;
        }

        if (!Number.isInteger(shiftQuantity) || shiftQuantity < 1) {
            alert("Please enter a valid number of shifts.");
            return;
        }

        const shiftCode = shiftTypes[shiftType];

        if (!shiftCode) {
            alert("Invalid shift type.");
            return;
        }

        try {
            //edit code moved 

            // save a new shift per day
            for (const day of shiftDays) {

                const dayCode = weekdays[day];
                const counterID = `${dayCode}_${shiftCode}`;

                // Counter doc keeps track of numbers
                const counterRef = doc(db, "shiftCounters", counterID);

                // generate shift id and number of shifts
                await runTransaction(db, async (transaction) => {

                    const counterSnapshot = await transaction.get(counterRef);

                    const currentNumber = counterSnapshot.exists()
                        ? counterSnapshot.data().count
                        : 0;

                    for (let i = 1; i <= shiftQuantity; i++) {

                        const nextNumber = currentNumber + i;

                        const shiftID =
                            `${dayCode}:${shiftCode}:${nextNumber}`;

                        const shiftRef = doc(db, "shifts", shiftID);

                        transaction.set(shiftRef, {
                            ShiftTime: {
                                StartTime: startTime,
                                EndTime: endTime
                            },
                            ShiftDate: {
                                StartDate: startDate,
                                EndDate: endDate || null
                            }
                        });
                    }
                    // Update counter
                    transaction.set(counterRef, {
                        count: currentNumber + shiftQuantity
                    });

                });
            }

            alert("Shift templates saved successfully!");

            shiftsForm.reset();

            if ((scheduleMode || shiftMode)&& window.scheduleCalendar) {
                const snapshot = await getDocs(collection(db, "shifts"));
            
                availableShifts = snapshot.docs.map(shiftDoc => ({
                    id: shiftDoc.id,
                    shiftTime: shiftDoc.data().ShiftTime,
                    shiftDate: shiftDoc.data().ShiftDate || {},
                    excludedDates: shiftDoc.data().ExcludedDates || []
                }));
            
                if (scheduleMode) {
                    drawSchedulingEvents();
                } else if (shiftMode) {
                    drawAvailableShiftEvents();
                }
            }

        } catch (error) {

            console.error("Error saving shift templates:", error);

            alert("Unable to save shifts. Please try again.");

        }

    });
}

// Save an open shift
const openShiftsForm = document.getElementById("openShiftsbtn");

if (openShiftsForm) {
    openShiftsForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        // Get form values
        const startTime = openShiftsForm.querySelector("#startTime").value;
        const endTime = openShiftsForm.querySelector("#endTime").value;
        const startDate = openShiftsForm.querySelector("#shiftStartDate").value;
        const endDate = openShiftsForm.querySelector("#shiftEndDate").value;
        const shiftType = openShiftsForm.querySelector("#shiftType").value;
        
        // Validate required fields
        if (!shiftType || !startTime || !endTime || !startDate) {
            console.log("Missing required fields:", {
                shiftType,
                startTime,
                endTime,
                startDate,
                endDate
            });

            alert("Please complete all required shift fields.");
            return;
        }

        // Get shift codes
        const date = new Date(`${startDate}T00:00:00`);
        const dayName = date.toLocaleDateString("en-US", {
            weekday: "long"
        });

        const dayCode = weekdays[dayName];
        const shiftCode = shiftTypes[shiftType];

        if (!dayCode || !shiftCode) {
            alert("Invalid shift type or date.");
            return;
        }

        // Format date for OpenShifts
        const [year, month, day] = startDate.split("-");
        const formattedStartDate = `${month}/${day}/${year}`;
        const formattedEndDate =`${month}/${day}/${year}`;

        try {

            // Search for an existing shift with the same date and times
            const shiftsQuery = query(
                collection(db, "shifts"),
                where("ShiftTime.StartTime", "==", startTime),
                where("ShiftTime.EndTime", "==", endTime),
                where("ShiftDate.StartDate", "==", startDate),
                where("ShiftDate.EndDate", "==", endDate)
            );

            const shiftsSnapshot = await getDocs(shiftsQuery);

            // Only reuse a shift with the matching weekday and shift type
            const matchingShift = shiftsSnapshot.docs.find(shiftDoc =>
                shiftDoc.id.startsWith(`${dayCode}:${shiftCode}:`)
            );

            let shiftRef;

            if (matchingShift) {

                // Reuse existing shift
                shiftRef = matchingShift.ref;

                console.log("Existing shift found:", shiftRef.id);

            } else {

                // No matching shift found, generate a new one using the counter
                const counterID = `${dayCode}_${shiftCode}`;
                const counterRef = doc(db, "shiftCounters", counterID);

                shiftRef = await runTransaction(db, async (transaction) => {

                    const counterSnapshot = await transaction.get(counterRef);

                    const currentNumber = counterSnapshot.exists()
                        ? counterSnapshot.data().count
                        : 0;

                    const nextNumber = currentNumber + 1;

                    // Generate shift ID
                    const shiftID = `${dayCode}:${shiftCode}:${nextNumber}`;

                    const newShiftRef = doc(db, "shifts", shiftID);

                    // Save new shift
                    transaction.set(newShiftRef, {
                        ShiftTime: {
                            StartTime: startTime,
                            EndTime: endTime
                        },
                        ShiftDate: {
                            StartDate: startDate,
                            EndDate: endDate
                        }
                    });

                    // Update counter
                    transaction.set(counterRef, {
                        count: nextNumber
                    });

                    return newShiftRef;
                });

                console.log("New shift created:", shiftRef.id);
            }

            // Check if the shift is already posted in OpenShifts
            const openShiftsQuery = query(
                collection(db, "OpenShifts"),
                where("Date", "==", formattedStartDate),
                where("shiftID", "==", shiftRef)
            );

            const openShiftsSnapshot = await getDocs(openShiftsQuery);

            if (!openShiftsSnapshot.empty) {
                alert("This shift is already posted in Open Shifts.");
                return;
            }

            // Add shift to OpenShifts
            await addDoc(collection(db, "OpenShifts"), {
                Date: formattedStartDate,
                shiftID: shiftRef
            });

            alert("Shift posted successfully!");

            openShiftsForm.reset();

            hideForm();

            loadOpenShifts(); 

        } catch (error) {

            console.error("Error posting open shift:", error);

            alert("Unable to post shift. Please try again.");

        }

    });
}

async function showShiftCalendar(allowAssignment) {
    if (sessionStorage.getItem("Title") !== "Manager") {
        alert("Only managers can create schedules.");
        return;
    }

    if (!window.scheduleCalendar) {
        alert("The calendar has not finished loading.");
        return;
    }

    const requestId = ++calendarViewRequestId;

    // switch modes
    scheduleMode = allowAssignment;
    shiftMode = !allowAssignment;

    window.isScheduleMode = allowAssignment;
    window.isShiftMode = !allowAssignment;

    if (scheduleControls) {
        scheduleControls.style.display =
            allowAssignment ? "block" : "none";
    }

    window.scheduleCalendar.onMonthChange = () => {
        if (scheduleMode) {
            drawSchedulingEvents();
        } else if (shiftMode) {
            drawAvailableShiftEvents();
        }
    };

    if (availableShifts.length > 0) {
        if (allowAssignment) {
            drawSchedulingEvents();
        } else {
            drawAvailableShiftEvents();
        }
    }

    try {
        const snapshot = await getDocs(collection(db, "shifts"));

        // ignore if view was switched
        if (requestId !== calendarViewRequestId) return;

        availableShifts = snapshot.docs.map(shiftDoc => ({
            id: shiftDoc.id,
            shiftTime: shiftDoc.data().ShiftTime,
            shiftDate: shiftDoc.data().ShiftDate || {},
            excludedDates: shiftDoc.data().ExcludedDates || []
        }));

        if (allowAssignment) {
            drawSchedulingEvents();
        } else {
            drawAvailableShiftEvents();
        }

        loadSavedAssignments()
            .then(() => {
                if (requestId !== calendarViewRequestId) return;

                if (scheduleMode) {
                    drawSchedulingEvents();
                } else if (shiftMode) {
                    drawAvailableShiftEvents();
                }
            })
            .catch(error => {
                console.error("Error loading saved assignments:", error);
            });

    } catch (error) {
        console.error("Error loading shifts:", error);
        alert("Unable to load available shifts.");
    }
}

function startShiftMode() {
    return showShiftCalendar(false);
}

function startScheduleMode() {
    return showShiftCalendar(true);
}

function exitShiftMode() {
    shiftMode = false;

    if (!window.scheduleCalendar) return;

    window.isShiftMode = false;
    window.scheduleCalendar.onMonthChange = null;
    window.scheduleCalendar.events = window.normalCalendarEvents || [];
    window.scheduleCalendar.draw();

    createScheduleBtn.style.display = "inline-block";
    showCreateShiftsBtn.style.display = "inline-block";

    availableShifts = [];
}

//exit scheduling mode
async function exitScheduleMode() {

    scheduleMode = false;

    if (!window.scheduleCalendar) return;

    window.isScheduleMode = false;

    const assignmentPanel = document.getElementById("shiftAssignmentPanel");

    if (assignmentPanel) {
        assignmentPanel.style.display = "none";
    }

    window.scheduleCalendar.onMonthChange = null;
    try {
        await loadCalendarEvents();
    } catch (error) {
        console.error("Error refreshing the calendar:", error);
    }

    scheduleControls.style.display = "none";
    createScheduleBtn.style.display = "inline-block";
    showCreateShiftsBtn.style.display = "inline-block";

    availableShifts = [];
}

//make shifts
function buildShiftEvents(currentDate, calendarPeriod = "month") {

    const events = [];

    let startDate;
    let numberOfDays;

    if (calendarPeriod === "day") {
        startDate = currentDate.clone().startOf("day");
        numberOfDays = 1;

    } else if (calendarPeriod === "week") {
        startDate = currentDate.clone().startOf("week");
        numberOfDays = 7;

    } else {
        startDate = currentDate.clone().startOf("month");
        numberOfDays = currentDate.daysInMonth();
    }

    // Loop through every day of the month.
    for (let i = 0; i < numberOfDays; i++) {

        const currentDay = startDate.clone().add(i, "days");
        const dayCode = currentDay.format("ddd");

        availableShifts.forEach((shift) => {

            if (!shift.id || !shift.shiftTime) {
                return;
            }

            const shiftParts = shift.id.split(":");
            const shiftDay = shiftParts[0];
            const shiftType = shiftParts[1];

            // display shifts according to the weeks.
            if (shiftDay !== dayCode) {
                return;
            }

            // check date range
            const shiftStartDate = shift.shiftDate?.StartDate;
            const shiftEndDate = shift.shiftDate?.EndDate;
            const currentDateString = currentDay.format("YYYY-MM-DD");
            // Skip dates that have been separated from this recurring template.
            if (shift.excludedDates?.includes(currentDateString)) {
                return;
            }

            //display the shift inside start and end dates
            if (shiftStartDate && currentDateString < shiftStartDate) {
                return;
            }

            if (shiftEndDate && currentDateString > shiftEndDate) {
                return;
            }

            const startTime = shift.shiftTime.StartTime;
            const endTime = shift.shiftTime.EndTime;

            if (startTime == null || endTime == null) {
                return;
            }

            const shiftNames = {
                M: "Morning",
                E: "Evening",
                N: "Night"
            };

            const shiftName = shiftNames[shiftType] || shiftType;

            events.push({
                eventName:
                    `${formatShiftTime(startTime)} - ${formatShiftTime(endTime)}`,
                shiftID: shift.id,
                shiftType: shiftName,
                shiftStart: startTime,
                shiftEnd: endTime,
                color: "orange",
                date: currentDay.clone()
            });

        });
    }

    //sort events by start time
    events.sort((a, b) => {
        return timeToMinutes(a.shiftStart) - timeToMinutes(b.shiftStart);
    });

    return events;
}

export function formatShiftTime(time) {
    if (typeof time === "string" && time.includes(":")) {
        const [hours, minutes] = time.split(":").map(Number);
        const period = hours >= 12 ? "PM" : "AM";
        const displayHour = hours % 12 || 12;

        return `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`;
    }

    if (typeof time === "number") {
        const period = time >= 12 ? "PM" : "AM";
        const displayHour = time % 12 || 12;

        return `${displayHour}:00 ${period}`;
    }

    return String(time);

}

//select a shift and find available staff members
window.selectShiftForScheduling = async function(shiftEvent) {
    if (!scheduleMode) return;

    const panel = document.getElementById("shiftAssignmentPanel");
    const details = document.getElementById("selectedShiftDetails");
    const employeeList = document.getElementById("availableEmployees");

    panel.style.display = "block";

    const selectedDate = shiftEvent.date.clone();
    const dayName = selectedDate.format("dddd");

    details.innerHTML = `
        <p><strong>${dayName}, ${selectedDate.format("MMMM D, YYYY")}</strong></p>
        <p>${shiftEvent.shiftType}: 
        ${formatShiftTime(shiftEvent.shiftStart)} -
        ${formatShiftTime(shiftEvent.shiftEnd)}</p>
    `;

    const key = getShiftKey(shiftEvent.shiftID, shiftEvent.date);

    const pending = pendingAssignments.find(item =>
        getShiftKey(item.shiftID, item.date) === key
    );

    const currentAssignment = pending
        ? (pending.employeeID ? pending : null)
        : savedAssignments.get(key);
    
    // display the pending change
    if (pending) {
        const pendingMessage = document.createElement("p");
        pendingMessage.className = "pending-change";

        if (pending.employeeID) {
            pendingMessage.innerHTML =
                `<strong>Pending change:</strong> Assigning to ${pending.employeeName}`;
        } else {
            pendingMessage.innerHTML =
                `<strong>Pending change:</strong> Unassigning this shift`;
        }

        details.appendChild(pendingMessage);
    }

    if (currentAssignment) {
        const unassignButton = document.createElement("button");
        unassignButton.type = "button";
        unassignButton.id = "unassgnmentBtn"
        unassignButton.textContent = "Unassign Employee";

        unassignButton.addEventListener("click", () => {
            stageUnassignment(shiftEvent);
        });

        details.appendChild(unassignButton);
    }

    employeeList.textContent = "Loading available employees...";

    try {
        const [availabilitySnapshot, timeOffSnapshot] = await Promise.all([
            getDocs(collection(db, "availability")),
            getDocs(collection(db, "TimeOff"))
        ]);
        
        const approvedTimeOffRecords = timeOffSnapshot.docs
            .map(timeOffDoc => timeOffDoc.data())
            .filter(record => record.Approved === true);

        const eligibleEmployees = [];

        for (const availabilityDoc of availabilitySnapshot.docs) {
            const availability = availabilityDoc.data();

            if (!availability.id) continue;

            // use availability within the start/end date
            const startDate = availability.StartDate?.toDate
                ? availability.StartDate.toDate()
                : new Date(availability.StartDate);

            if (startDate > selectedDate.toDate()) continue;

            const dayAvailability =
                availability.DayTimeAvail?.[dayName];

            if (!dayAvailability) continue;

            
            const availableStart = timeToMinutes(dayAvailability.StartTime);
            const availableEnd = timeToMinutes(dayAvailability.EndTime);

            const shiftStart = timeToMinutes(shiftEvent.shiftStart);
            const shiftEnd = timeToMinutes(shiftEvent.shiftEnd);

            // Reject invalid or unrecognized time values.
            if (
                !Number.isFinite(availableStart) ||
                !Number.isFinite(availableEnd) ||
                !Number.isFinite(shiftStart) ||
                !Number.isFinite(shiftEnd)
            ) {
                continue;
            }

            if (shiftEnd <= shiftStart) continue;

            // Employee must be available for the entire shift.
            if (availableStart > shiftStart || availableEnd < shiftEnd) {
                continue;
            }


            const userDoc = await getDoc(availability.id);

            if (!userDoc.exists()) continue;

            const userData = userDoc.data();

            const employee = {
                id: userDoc.id,
                name: userData.Name || userDoc.id
            };

            // Don't show employees who have approved timeOff
            if (hasApprovedTimeOff(employee.id, shiftEvent, approvedTimeOffRecords)) {
                continue;
            }

            // Don't show employees who already have an overlapping shift
            if (hasEmployeeOverlappingShift(employee.id, shiftEvent)) {
                continue;
            }

            eligibleEmployees.push(employee);
        }

        if (eligibleEmployees.length === 0) {
            employeeList.innerHTML =
                "<p>No employees have matching availability for this shift.</p>";
            return;
        }

        employeeList.innerHTML = "";

        eligibleEmployees.forEach(employee => {
            const employeeRow = document.createElement("div");
            employeeRow.className = "available-employee";

            const employeeName = document.createElement("span");
            employeeName.textContent = employee.name;

            const assignButton = document.createElement("button");
            assignButton.type = "button";
            assignButton.id = "assignBtn";
            assignButton.textContent = "Assign";

            assignButton.addEventListener("click", () => {
                stageAssignment(employee, shiftEvent);
            });

            employeeRow.appendChild(employeeName);
            employeeRow.appendChild(assignButton);

            employeeList.appendChild(employeeRow);
        });

    } catch (error) {
        console.error("Error finding available employees:", error);
        employeeList.textContent =
            "Unable to load available employees.";
    }
};


export function timeToMinutes(time) {
    if (typeof time === "number") {
      return time * 60;
    }
  
    if (typeof time === "string") {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + (minutes || 0);
    }
  
    return null;
}

//acknowledge timeoff reqs and avoid scheduling employyes for a shift at that time
function hasApprovedTimeOff(employeeID, shiftEvent, timeOffRecords) {
    const shiftDate = shiftEvent.date.format("YYYY-MM-DD");

    const shiftStart = timeToMinutes(shiftEvent.shiftStart);
    const shiftEnd = timeToMinutes(shiftEvent.shiftEnd);

    return timeOffRecords.some(record => {
        if (record.Approved !== true) return false;

        if (record.id?.path !== `userInfo/${employeeID}`) {
            return false;
        }

        const startDate = record.StartDayTime;
        const endDate = record.EndDayTime;

        if (!startDate || !endDate) return false;

        if (shiftDate < startDate || shiftDate > endDate) {
            return false;
        }

        // no times means full day off
        if (!record.StartTime || !record.EndTime) {
            return true;
        }

        const timeOffStart = timeToMinutes(record.StartTime);
        const timeOffEnd = timeToMinutes(record.EndTime);

        if (!Number.isFinite(timeOffStart) || !Number.isFinite(timeOffEnd)) {
            return true;
        }

        // Check whether the shift overlaps the requested time off.
        return shiftStart < timeOffEnd &&
               timeOffStart < shiftEnd;
    });
}
  
function shiftsOverlap(startA, endA, startB, endB) {
    return startA < endB && startB < endA;
}

//check assigned shifts along with pending to prevent overlapping assignments
function hasEmployeeOverlappingShift(employeeID, shiftEvent) {
    const dateKey = shiftEvent.date.format("YYYY-MM-DD");
    const targetKey = getShiftKey(shiftEvent.shiftID, shiftEvent.date);

    const checkedKeys = new Set();

    const overlapsTarget = (start, end) => {
        const otherStart = timeToMinutes(start);
        const otherEnd = timeToMinutes(end);

        if (
            !Number.isFinite(otherStart) ||
            !Number.isFinite(otherEnd) ||
            otherEnd <= otherStart
        ) {
            return false;
        }

        return shiftsOverlap(
            timeToMinutes(shiftEvent.shiftStart),
            timeToMinutes(shiftEvent.shiftEnd),
            otherStart,
            otherEnd
        );
    };

    // check saved assingments and pending assignments
    for (const [key, saved] of savedAssignments) {
        if (
            key === targetKey ||
            !key.startsWith(`${dateKey}|`)
        ) {
            continue;
        }

        const pending = pendingAssignments.find(item =>
            getShiftKey(item.shiftID, item.date) === key
        );

        checkedKeys.add(key);

        // pending change replaces the saved assignment
        if (pending) {
            if (
                pending.employeeID === employeeID &&
                overlapsTarget(pending.shiftStart, pending.shiftEnd)
            ) {
                return true;
            }

            continue;
        }

        if (saved.employeeID !== employeeID) continue;

        const otherShiftID = key.slice(dateKey.length + 1);
        const otherShift = availableShifts.find(
            shift => shift.id === otherShiftID
        );

        if (
            otherShift &&
            overlapsTarget(
                otherShift.shiftTime?.StartTime,
                otherShift.shiftTime?.EndTime
            )
        ) {
            return true;
        }
    }

    for (const pending of pendingAssignments) {
        const key = getShiftKey(pending.shiftID, pending.date);

        if (
            key === targetKey ||
            checkedKeys.has(key) ||
            !pending.date.isSame(shiftEvent.date, "day") ||
            pending.employeeID !== employeeID
        ) {
            continue;
        }

        if (overlapsTarget(pending.shiftStart, pending.shiftEnd)) {
            return true;
        }
    }

    return false;
}

//pending assignments
function stageAssignment(employee, shiftEvent) {
    // check for a pending assignment
    const existingIndex = pendingAssignments.findIndex(item =>
        item.shiftID === shiftEvent.shiftID &&
        item.date.isSame(shiftEvent.date, "day")
    );

    // prevent overlap for pending assignments
    if (hasEmployeeOverlappingShift(employee.id, shiftEvent)) {
        alert(`${employee.name} already has an overlapping shift.`);
        return false;
    }

    const assignment = {
        employeeID: employee.id,
        employeeName: employee.name,
        shiftID: shiftEvent.shiftID,
        date: shiftEvent.date.clone(),
        shiftStart: shiftEvent.shiftStart,
        shiftEnd: shiftEvent.shiftEnd
    };

    if (existingIndex !== -1) {
        pendingAssignments[existingIndex] = assignment;
    } else {
        pendingAssignments.push(assignment);
    }

    // display pending employee name
    const event = window.scheduleCalendar.events.find(item =>
        item.shiftID === shiftEvent.shiftID &&
        item.date.isSame(shiftEvent.date, "day")
    );
    
    if (event) {
        event.employeeID = employee.id;
        event.employeeName = employee.name;
        event.eventName =
            `${formatShiftTime(event.shiftStart)} - ${formatShiftTime(event.shiftEnd)} — ${employee.name}`;
        event.color = "purple";
        event.isAssigned = true;
    
        updateShiftEventInPlace(event);

        return true;
    }
}

//pending unassignments
function stageUnassignment(shiftEvent) {
    const key = getShiftKey(shiftEvent.shiftID, shiftEvent.date);

    const existingIndex = pendingAssignments.findIndex(item =>
        getShiftKey(item.shiftID, item.date) === key
    );

    const assignment = {
        employeeID: null,
        employeeName: null,
        shiftID: shiftEvent.shiftID,
        date: shiftEvent.date.clone(),
        shiftStart: shiftEvent.shiftStart,
        shiftEnd: shiftEvent.shiftEnd
    };

    if (existingIndex !== -1) {
        pendingAssignments[existingIndex] = assignment;
    } else {
        pendingAssignments.push(assignment);
    }

    const event = window.scheduleCalendar.events.find(item =>
        item.shiftID === shiftEvent.shiftID &&
        item.date.isSame(shiftEvent.date, "day")
    );

    if (event) {
        event.employeeID = null;
        event.employeeName = null;
        event.eventName =
            `${formatShiftTime(event.shiftStart)} - ${formatShiftTime(event.shiftEnd)}`;
        event.color = "purple";
        event.isAssigned = false;

        updateShiftEventInPlace(event);
    }
}

// display created shifts
function drawAvailableShiftEvents(skipAnimation = false) {
    const calendar = window.scheduleCalendar;

    if (!calendar) return;

    const events = buildShiftEvents(
        calendar.current,
        calendar.calendarPeriod
    );

    const showAssignments =
        showEmployeeAssignmentsToggle?.checked === true;

    events.forEach(event => {
        const key = getShiftKey(event.shiftID, event.date);
        const assignment = savedAssignments.get(key);

        if (showAssignments && assignment) {
            event.eventName += ` — ${assignment.employeeName}`;
            event.employeeID = assignment.employeeID;
            event.employeeName = assignment.employeeName;
            event.isAssigned = true;
            event.color = "blue";
        }
    });

    calendar.events = events;
    calendar.draw(skipAnimation);
}

function updateShiftAssignmentsInPlace() {
    const calendar = window.scheduleCalendar;

    if (!calendar || !shiftMode) return;

    const showAssignments =
        showEmployeeAssignmentsToggle?.checked === true;

    calendar.events.forEach(event => {
        const key = getShiftKey(event.shiftID, event.date);
        const assignment = savedAssignments.get(key);

        event.eventName =
            `${formatShiftTime(event.shiftStart)} - ${formatShiftTime(event.shiftEnd)}`;

        if (showAssignments && assignment) {
            event.eventName += ` — ${assignment.employeeName}`;
            event.employeeID = assignment.employeeID;
            event.employeeName = assignment.employeeName;
            event.isAssigned = true;
            event.color = "blue";
        } else {
            event.employeeID = null;
            event.employeeName = null;
            event.isAssigned = false;
            event.color = "orange";
        }

        // Update the existing calendar element without redrawing
        const element = calendar.el.querySelector(
            `[data-shift-key="${key}"]`
        );

        if (!element) return;

        const nameElement = element.querySelector(
            ".calendar-event-name, .agenda-event-name"
        );

        const colorElement = element.querySelector(".event-category");

        if (nameElement) {
            nameElement.textContent = event.eventName;
        }

        if (colorElement) {
            colorElement.className =
                `event-category ${event.color}`;
        }
    });
}

//draws events on the scheduling calendar
function drawSchedulingEvents() {
    if (!window.scheduleCalendar) return;

    const calendar = window.scheduleCalendar;
    const events = buildShiftEvents(
        calendar.current,
        calendar.calendarPeriod
    );

    events.forEach(event => {
        const key = getShiftKey(event.shiftID, event.date);

        const pending = pendingAssignments.find(item =>
            getShiftKey(item.shiftID, item.date) === key
        );

        const assignment = pending
            ? (pending.employeeID ? pending : null)
            : savedAssignments.get(key);

        if (assignment) {
            event.employeeID = assignment.employeeID;
            event.employeeName = assignment.employeeName;
            event.eventName += ` — ${assignment.employeeName}`;
            event.isAssigned = true;
        } else {
            event.isAssigned = false;
        }

        if (pending) {
            event.color = "purple";
        } else if (assignment) {
            event.color = "blue";
        } else {
            event.color = "orange";
        }
    });

    calendar.events = events;
    calendar.draw();
}

function updateShiftEventInPlace(shiftEvent) {
    const key = getShiftKey(shiftEvent.shiftID, shiftEvent.date);

    const calendar = window.scheduleCalendar;
    if (!calendar) return;

    //find matching event
    const elements = calendar.el.querySelectorAll(
        ".calendar-event, .agenda-event"
    );

    let updated = false;

    elements.forEach(element => {
        if (element.dataset.shiftKey !== key) return;

        const nameElement = element.querySelector(
            ".calendar-event-name, .agenda-event-name"
        );

        const colorElement = element.querySelector(".event-category");

        if (nameElement) {
            nameElement.textContent = shiftEvent.eventName;
        }

        if (colorElement) {
            colorElement.className =
                `event-category ${shiftEvent.color}`;
        }

        updated = true;
    });

    console.log("Shift updated in place:", key, updated);
}

//assign employees to shifts
async function saveSchedule() {
    if (pendingAssignments.length === 0) {
        alert("There are no pending assignments to save.");
        return;
    }

    const saveButton = document.getElementById("saveScheduleBtn");

    try {
        if (saveButton) saveButton.disabled = true;
    
        // Refresh saved assignments before validating.
        await loadSavedAssignments();

        // Load approved time-off records before validating assignments.
        const timeOffSnapshot = await getDocs(collection(db, "TimeOff"));

        const approvedTimeOffRecords = timeOffSnapshot.docs
            .map(timeOffDoc => timeOffDoc.data())
            .filter(record => record.Approved === true);
    
        // Check every pending assignment for overlaps.
        for (const assignment of pendingAssignments) {
            if (!assignment.employeeID) continue;
    
            const employee = {
                id: assignment.employeeID,
                name: assignment.employeeName
            };
    
            const shiftEvent = {
                shiftID: assignment.shiftID,
                date: assignment.date,
                shiftStart: assignment.shiftStart,
                shiftEnd: assignment.shiftEnd
            };

            //if a timeoff req is approved while there is a pending shift assignment for the same time period
            if (hasApprovedTimeOff(employee.id, shiftEvent,approvedTimeOffRecords)) {
                alert(
                    `${employee.name} has approved time off that conflicts with ` +
                    `the ${assignment.shiftID} shift on ${assignment.date.format("YYYY-MM-DD")}. ` +
                    `Please correct the assignment before saving.`
                );
                return;
            }
    
            if (hasEmployeeOverlappingShift(employee.id, shiftEvent)) {
                alert(
                    `${employee.name} has overlapping shifts. ` +
                    `Please correct the assignments before saving.`
                );
                return;
            }
        }
    
        // group shifts based on week
        const weeklyAssignments = {};

        pendingAssignments.forEach(assignment => {
            const sunday = assignment.date.clone().startOf("week");
            const scheduleID = sunday.format("YYYY-MM-DD");

            if (!weeklyAssignments[scheduleID]) {
                weeklyAssignments[scheduleID] = [];
            }

            weeklyAssignments[scheduleID].push(assignment);
        });

        for (const [scheduleID, assignments] of Object.entries(weeklyAssignments)) {
            const scheduleRef = doc(db, "schedule", scheduleID);

            await runTransaction(db, async transaction => {
                const scheduleSnapshot = await transaction.get(scheduleRef);

                const weeklySchedule = scheduleSnapshot.exists()
                    ? scheduleSnapshot.data().schedule || {}
                    : {};

                assignments.forEach(assignment => {
                    const dayName = assignment.date.format("dddd");

                    const daySchedule = weeklySchedule[dayName] || {};

                    const shiftRef = doc(db, "shifts", assignment.shiftID);

                    // find the shifts slot
                    let slotName = Object.keys(daySchedule).find(key =>
                        daySchedule[key]?.ShiftID?.path === shiftRef.path
                    );

                    // handle unassignment
                    if (!assignment.employeeID) {
                        if (slotName) {
                            delete daySchedule[slotName];
                        }

                        // Remove the weekday if no shifts remain
                        if (Object.keys(daySchedule).length === 0) {
                            delete weeklySchedule[dayName];
                        } else {
                            weeklySchedule[dayName] = daySchedule;
                        }

                        return;
                    }

                    const employeeRef = doc(db, "userInfo", assignment.employeeID);

                    // Find an empty slot if shift isn't already in the schedule
                    if (!slotName) {
                        let number = 1;

                        while (daySchedule[`Shift${number}`]) {
                            number++;
                        }

                        slotName = `Shift${number}`;
                    }

                    const existingAssignment = daySchedule[slotName];

                    if (
                        existingAssignment?.Associate &&
                        existingAssignment.Associate.path !== employeeRef.path
                    ) {
                        throw new Error(
                            `The ${assignment.shiftID} shift on ${dayName} has already been assigned to someone else.`
                        );
                    }

                    daySchedule[slotName] = {
                        Associate: employeeRef,
                        ShiftID: shiftRef
                    };

                    weeklySchedule[dayName] = daySchedule;
                });

                transaction.set(scheduleRef, {
                    scheduleID,
                    schedule: weeklySchedule
                });
            });
        }

        pendingAssignments.forEach(assignment => {
            const key = getShiftKey(assignment.shiftID, assignment.date);

            if (assignment.employeeID) {
                savedAssignments.set(key, {
                    employeeID: assignment.employeeID,
                    employeeName: assignment.employeeName
                });
            } else {
                savedAssignments.delete(key);
            }
        });

        // update calendar events
        pendingAssignments.forEach(assignment => {
            const event = window.scheduleCalendar.events.find(item =>
                item.shiftID === assignment.shiftID &&
                item.date.isSame(assignment.date, "day")
            );

            if (!event) return;

            const key = getShiftKey(assignment.shiftID, assignment.date);
            const saved = savedAssignments.get(key);

            if (saved) {
                event.employeeID = saved.employeeID;
                event.employeeName = saved.employeeName;
                event.eventName =
                    `${formatShiftTime(event.shiftStart)} - ${formatShiftTime(event.shiftEnd)} — ${saved.employeeName}`;
                event.color = "blue";
                event.isAssigned = true;
            } else {
                event.employeeID = null;
                event.employeeName = null;
                event.eventName =
                    `${formatShiftTime(event.shiftStart)} - ${formatShiftTime(event.shiftEnd)}`;
                event.color = "orange";
                event.isAssigned = false;
            }

            updateShiftEventInPlace(event);
        });

        pendingAssignments = [];

        alert("Schedule saved successfully!");

    } catch (error) {
        console.error("Error saving schedule:", error);
        alert(error.message || "Unable to save the schedule.");
    } finally {
        if (saveButton) saveButton.disabled = false;
    }
}

//btn listeners
if (showEmployeeAssignmentsToggle) {
    showEmployeeAssignmentsToggle.addEventListener("change", () => {
        updateShiftAssignmentsInPlace();
    });
}

if (createScheduleBtn) {
    createScheduleBtn.addEventListener("click", () => {
        closeOtherPanel("schedule");
        startScheduleMode();
    });
}

if (showCreateShiftsBtn) {
    showCreateShiftsBtn.addEventListener("click", async () => {
        closeOtherPanel("shift");

        if (shiftsForm) {
            shiftsForm.style.display = "none";
        }

        if (shiftManagementPanel) {
            shiftManagementPanel.style.display = "block";
        }

        await startShiftMode();
    });
}

if (createNewShiftBtn) {
    createNewShiftBtn.addEventListener("click", () => {
        hideForm();

        if (shiftsForm) {
            shiftsForm.style.display = "block";
        }
    });
}

if (postShiftButton) {
    postShiftButton.addEventListener("click", () => {
        if (OpenShiftsForm.style.display === "none") {
            OpenShiftsForm.style.display = "block";
        } else {
            hideForm();
        }
    });
}

if (exitScheduleBtn) {
    exitScheduleBtn.addEventListener(
        "click",
        exitScheduleMode
    );
}

if (exitShiftManagementBtn) {
    exitShiftManagementBtn.addEventListener("click", () => {
        if (shiftManagementPanel) {
            shiftManagementPanel.style.display = "none";
        }

        if (shiftsForm) {
            shiftsForm.style.display = "none";
        }

        exitShiftMode();
    });
}

const saveScheduleBtn = document.getElementById("saveScheduleBtn");

if (saveScheduleBtn) {
    saveScheduleBtn.addEventListener("click", saveSchedule);
}

const cancelPendingBtn = document.getElementById("cancelPendingBtn");

if (cancelPendingBtn) {
    cancelPendingBtn.addEventListener("click", () => {
        if (pendingAssignments.length === 0) {
            alert("There are no pending changes to cancel.");
            return;
        }

        const confirmed = confirm(
            "Are you sure you want to cancel all pending schedule changes?"
        );

        if (!confirmed) return;

        // delete all pending changes to the schedule
        pendingAssignments = [];

        const assignmentPanel = document.getElementById("shiftAssignmentPanel");
        const employeeList = document.getElementById("availableEmployees");
        const details = document.getElementById("selectedShiftDetails");

        if (assignmentPanel) assignmentPanel.style.display = "none";
        if (employeeList) employeeList.textContent = "Select a shift on the calendar.";
        if (details) details.innerHTML = "";

        drawSchedulingEvents();

        alert("All pending changes have been cancelled.");
    });
}

//connection to shiftManagements.js
initializeShiftManagement({
    getAvailableShifts: () => availableShifts,
    setAvailableShifts: (shifts) => {
        availableShifts = shifts;
    },
    getSavedAssignments: () => savedAssignments,
    getShiftMode: () => shiftMode,
    drawAvailableShiftEvents: drawAvailableShiftEvents,
    timeToMinutes: timeToMinutes,
    formatShiftTime: formatShiftTime,
    getShiftKey: getShiftKey,
    shiftsForm: shiftsForm,
    hideForm: hideForm
});


// Read only connection for the auto-scheduler
window.autoSchedulerBridge = {
    getSchedulingState() {
        return {
            savedAssignments: Array.from(
                savedAssignments.entries()
            ).map(([key, assignment]) => ({
                key,
                employeeID: assignment.employeeID,
                employeeName: assignment.employeeName
            })),

            pendingAssignments: pendingAssignments.map(assignment => ({
                employeeID: assignment.employeeID,
                employeeName: assignment.employeeName,
                shiftID: assignment.shiftID,
                date: assignment.date.format("YYYY-MM-DD"),
                shiftStart: assignment.shiftStart,
                shiftEnd: assignment.shiftEnd
            })),

            availableShifts: availableShifts.map(shift => ({
                id: shift.id,
                shiftTime: shift.shiftTime,
                shiftDate: shift.shiftDate,
                excludedDates: [...(shift.excludedDates || [])]
            }))
        };
    },

    stageGeneratedAssignments(assignments, options) {
        if (!scheduleMode || !window.scheduleCalendar) {
            throw new Error(
                "Please open Schedule mode before generating assignments."
            );
        }

        const {
            existingOption,
            startDate,
            endDate
        } = options;

        const start = moment(startDate, "YYYY-MM-DD", true);
        const end = moment(endDate, "YYYY-MM-DD", true);

        if (!start.isValid() || !end.isValid() || end.isBefore(start, "day")) {
            throw new Error("The selected date range is invalid.");
        }

        // Validate generated shifts
        for (const assignment of assignments) {
            const shift = availableShifts.find(
                item => item.id === assignment.shiftID
            );

            if (!shift?.shiftTime) {
                throw new Error(
                    `Unable to find shift template ${assignment.shiftID}.`
                );
            }

            if (!assignment.employeeID) {
                throw new Error("A generated assignment is missing an employee.");
            }
        }

        const savedInRange = [];

        if (existingOption === "replace") {
            for (const [key] of savedAssignments) {
                const separator = key.indexOf("|");
                const dateString = key.slice(0, separator);
                const shiftID = key.slice(separator + 1);
                const date = moment(dateString, "YYYY-MM-DD", true);

                if (!date.isValid() || date.isBefore(start, "day") ||
                    date.isAfter(end, "day")) {
                    continue;
                }


                // const templateID = shiftID.split(":ONE:")[0];

                const shift = availableShifts.find(
                    item => item.id === shiftID
                    // item => item.id === shiftID || item.id === templateID
                );

                if (!shift?.shiftTime) {
                    throw new Error(
                        `Unable to find the shift template for ${shiftID} on ${dateString}.`
                    );
                }

                savedInRange.push({
                    shiftID,
                    date,
                    shiftStart: shift.shiftTime.StartTime,
                    shiftEnd: shift.shiftTime.EndTime
                });
            }

            pendingAssignments = pendingAssignments.filter(item =>
                item.date.isBefore(start, "day") ||
                item.date.isAfter(end, "day")
            );

            savedInRange.forEach(shiftEvent => {
                stageUnassignment(shiftEvent);
            });
        }

        const stagedAssignments = [];
        const failedAssignments = [];

        assignments.forEach(assignment => {
            const shift = availableShifts.find(
                item => item.id === assignment.shiftID
            );

            const employee = {
                id: assignment.employeeID,
                name: assignment.employeeName || "Unknown Employee"
            };

            const shiftEvent = {
                shiftID: assignment.shiftID,
                shiftType: assignment.shiftType,
                date: moment(assignment.date, "YYYY-MM-DD", true),
                shiftStart: shift.shiftTime.StartTime,
                shiftEnd: shift.shiftTime.EndTime
            };

            const succeeded = stageAssignment(employee, shiftEvent);

            if (succeeded) {
                stagedAssignments.push(assignment);
            } else {
                failedAssignments.push(assignment);
            }
        });

        // redraw calendar with the changes
        drawSchedulingEvents();

        return {
            stagedCount: stagedAssignments.length,
            failedAssignments
        };
    }
};
