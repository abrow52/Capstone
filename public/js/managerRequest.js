//manager interactions with requests

import { db } from "./firebase.js";

import {collection, getDocs, updateDoc, doc, addDoc, deleteDoc, getDoc, writeBatch} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { formatTime } from "./calendar.js";

//logged-in user information
const currentUserID = sessionStorage.getItem("userID");
const currentUserName = sessionStorage.getItem("Name");
const currentTitle = sessionStorage.getItem("Title");

export async function ManagerloadShiftRequests() {
    const weekdays = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday"
    ];

    const pendingDiv = document.getElementById("pendingReqs");
    const approvedDiv = document.getElementById("approvedReqs");
    const deniedDiv = document.getElementById("deniedReqs");

    pendingDiv.innerHTML = "";
    approvedDiv.innerHTML = "";
    deniedDiv.innerHTML = "";

    const snapshot = await getDocs(collection(db, "Requests"));
    const template = document.getElementById("requestTemplate");

    //sorting requests based on submission time
    const sortedRequests = [...snapshot.docs].sort((a, b) => {
        const aTime = a.data().submittedAt?.toMillis() ?? 0;
        const bTime = b.data().submittedAt?.toMillis() ?? 0;
        return bTime - aTime;
    });

    let approvedCount = 0;
    let deniedCount = 0;

    for (const requestDoc of sortedRequests) {
        const request = requestDoc.data();

        if (request.Status === "Approved") {
            if (approvedCount >= 3) continue;
            approvedCount++;
        } else if (request.Status === "Denied") {
            if (deniedCount >= 3) continue;
            deniedCount++;
        }

        const card = template.content.cloneNode(true);

        console.log("Request type:", request.reqType);
        console.log("Request ID:", requestDoc.id);
        console.log("Request data:", request);

        //different display types for the types of requests
        if (request.reqType === "timeOff") {
            card.querySelector(".requestName").textContent =
                "Associate: " + (request.Name || "Unknown");

        card.querySelector(".requestDate");
        if (request.startDate === request.endDate){
            card.querySelector(".requestDate").textContent =
                "Date: " + request.startDate;
        } else {
            card.querySelector(".requestDate").textContent =
                "Start Date: " + request.startDate +
                " End Date: " + request.endDate;
        }
        
        card.querySelector(".requestTime");
        if (!request.StartTime && !request.EndTime){
            card.querySelector(".requestTime").textContent =
                "Time: All Day";
        } else {
            card.querySelector(".requestTime").textContent =
                "Time: " + formatTime(request.StartTime) + " - " + formatTime(request.EndTime);
        }

        card.querySelector(".requestStatus").textContent =
            "Status: " + request.Status;

        card.querySelector(".leaveType").textContent =
            "Leave Type: " + request.leaveType;

            card.querySelector(".requestType").textContent =
                "Request Type: " + request.reqType;

            
        } else if (request.reqType === "availabilityChange"){
            const effectiveDate = request.StartDate?.toDate
                ? request.StartDate.toDate()
                : new Date(request.StartDate);

            const availabilityDetails = weekdays.map(day => {
                const times = request.DayTimeAvail?.[day];

                if (!times) {
                    return `${day}: Unavailable`;
                }

                return `${day}: ${formatTime(times.StartTime)} - ${formatTime(times.EndTime)}`;
            }).join("\n");

            card.querySelector(".requestName").textContent =
                "Associate: " + (request.Name || "Unknown");

            card.querySelector(".requestDate").textContent =
                "Effective Date: " + effectiveDate.toLocaleDateString();

            card.querySelector(".requestTime").textContent =
                availabilityDetails;

            card.querySelector(".requestStatus").textContent =
                "Status: " + request.Status;

            card.querySelector(".requestType").textContent =
                "Request Type: Availability Change";
        } else {
            card.querySelector(".requestName").textContent =
                "Associate: " + (request.Name || "Unknown");

            card.querySelector(".requestDate").textContent =
                "Date: " + (request.Date || "Unknown");

            card.querySelector(".requestTime").textContent =
                "Time: " + formatTime(request.StartTime) +
                " - " + formatTime(request.EndTime);

            card.querySelector(".requestStatus").textContent =
                "Status: " + request.Status;

            card.querySelector(".requestType").textContent =
            "Request Type: " + request.reqType;
        }

        const approveButton = card.querySelector(".approveButton");
        const denyButton = card.querySelector(".denyButton");

        if (request.Status !== "Pending") {
            approveButton.remove();
            denyButton.remove();
        }

        approveButton.addEventListener("click", async function() {
            try {
                //different functionality for the kind of request 
                if (request.reqType === "pickupShift") {
                    
                    //if it gets approved, this adds it to the schedule
                    const associateRef = doc(db, "userInfo", request.UserID);

                    const shiftRef = typeof request.shiftID === "string"
                        ? doc(db, "shifts", request.shiftID)
                        : request.shiftID;

                    const weekStart = moment(request.Date, "MM/DD/YYYY")
                        .startOf("week")
                        .format("YYYY-MM-DD");

                    const scheduleRef = doc(db, "schedule", weekStart);
                    const scheduleSnapshot = await getDoc(scheduleRef);

                    if (!scheduleSnapshot.exists()) {
                        alert("The weekly schedule could not be found.");
                        return;
                    }

                    const dayName = moment(request.Date, "MM/DD/YYYY").format("dddd");
                    const scheduleData = scheduleSnapshot.data().schedule || {};
                    const daySchedule = scheduleData[dayName] || {};

                    const shiftKeys = Object.keys(daySchedule)
                        .filter(key => /^Shift\d+$/.test(key))
                        .sort((a, b) => Number(a.replace("Shift", "")) - Number(b.replace("Shift", "")));

                    let slotName = shiftKeys.find(key =>
                        !daySchedule[key]?.Associate && !daySchedule[key]?.ShiftID
                    );

                    if (!slotName) {
                        const nextNumber = shiftKeys.length > 0
                            ? Math.max(...shiftKeys.map(key => Number(key.replace("Shift", "")))) + 1
                            : 1;

                        slotName = `Shift${nextNumber}`;
                    }

                    const batch = writeBatch(db);

                    batch.update(scheduleRef, {
                        [`schedule.${dayName}.${slotName}`]: {
                            Associate: associateRef,
                            ShiftID: shiftRef
                        }
                    });

                    batch.update(doc(db, "Requests", requestDoc.id), {
                        Status: "Approved"
                    });

                    await batch.commit();

                    alert("Request approved!");
                    ManagerloadShiftRequests();

                } else if (request.reqType === "dropShift") {

                    // Find the associate's weekly schedule
                    const weekStart = moment(request.Date, "MM/DD/YYYY")
                    .startOf("week")
                    .format("YYYY-MM-DD");

                    const scheduleRef = doc(db, "schedule", weekStart);
                    const scheduleSnapshot = await getDoc(scheduleRef);

                    if (!scheduleSnapshot.exists()) {
                    alert("The weekly schedule could not be found.");
                    return;
                    }

                    const shiftRef = typeof request.shiftID === "string"
                    ? doc(db, "shifts", request.shiftID)
                    : request.shiftID;

                    const associateRef = doc(db, "userInfo", request.UserID);

                    const dayName = moment(request.Date, "MM/DD/YYYY").format("dddd");
                    const scheduleData = scheduleSnapshot.data().schedule || {};
                    const daySchedule = scheduleData[dayName] || {};

                    // Find the schedule matching this shift and associate
                    const slotName = Object.keys(daySchedule).find(key => {
                    const slot = daySchedule[key];

                    return slot?.ShiftID?.path === shiftRef.path &&
                    slot?.Associate?.path === associateRef.path;
                    });

                    if (!slotName) {
                    alert("Could not find this shift assigned to the associate.");
                    return;
                    }

                    const batch = writeBatch(db);

                    // Remove the associate, but keep the shift slot
                    batch.update(scheduleRef, {
                    [`schedule.${dayName}.${slotName}.Associate`]: null
                });

                const openShiftRef = doc(collection(db, "OpenShifts"));
                batch.set(openShiftRef, {
                Date: request.Date,
                shiftID: shiftRef
                });

                batch.update(doc(db, "Requests", requestDoc.id), {
                Status: "Approved"
                });

                await batch.commit();

                alert("Request approved! The shift is now available.");
                ManagerloadShiftRequests();

                } else if (request.reqType === "timeOff") {
                    //if its a time-off request, it adds it to the time-off db
                    await addDoc(collection(db, "TimeOff"), {
                        Approved: true,
                        DateSubmitted: new Date(), 
                        EndDayTime: request.endDate,
                        StartDayTime: request.startDate,
                        StartTime: request.StartTime || "",
                        EndTime: request.EndTime || "",
                        id: doc(db, "userInfo", request.UserID)
                        });

                    await updateDoc(doc(db, "Requests", requestDoc.id), {
                        Status: "Approved"
                    });

                    alert("Time-off request approved!");

                    ManagerloadShiftRequests();
                } else if (request.reqType === "availabilityChange"){
                    const batch = writeBatch(db);

                    const availabilityRef = doc(collection(db, "availability"));
                    const requestRef = doc(db, "Requests", requestDoc.id);

                    // Add the approved availability to the active availability collection
                    batch.set(availabilityRef, {
                        id: doc(db, "userInfo", request.UserID),
                        StartDate: request.StartDate,
                        DayTimeAvail: request.DayTimeAvail
                    });

                    // Mark the request as approved
                    batch.update(requestRef, {
                        Status: "Approved"
                    });

                    await batch.commit();

                    alert("Availability change approved!");

                    ManagerloadShiftRequests();
                }
            } catch (error) {
                console.error("Error approving request:", error);
                alert("Unable to approve request.");
            }
        });

        denyButton.addEventListener("click", async function() {
            try {
                if (request.reqType === "pickupShift") {
                    //if its a pickup shift request, it just changes the status to denied  and readds the shift to the openshifts db
                    await updateDoc(doc(db, "Requests", requestDoc.id), {
                        Status: "Denied"
                    });

                    await addDoc(collection(db, "OpenShifts"), {
                        Date: request.Date,
                        shiftID: request.shiftID
                    });

                    await deleteDoc(doc(db, "Requests", requestDoc.id));

                    alert("Request denied. Shift is available again!");
                    ManagerloadShiftRequests();

                } else if (request.reqType === "dropShift") {
                    //the drop shift request is denied. 
                    await updateDoc(doc(db, "Requests", requestDoc.id), {
                        Status: "Denied"
                    });

                    alert("Request denied.");
                    ManagerloadShiftRequests();
                } else if (request.reqType === "timeOff") {
                    //just changes the status to denied for time-off requests
                    await updateDoc(doc(db, "Requests", requestDoc.id), {
                        Status: "Denied"
                    });

                    alert("Time-off request denied.");

                    ManagerloadShiftRequests();
                } else if (request.reqType === "availabilityChange"){
                    await updateDoc(doc(db, "Requests", requestDoc.id), {
                        Status: "Denied"
                    });
                
                    alert("Availability change denied.");
                
                    ManagerloadShiftRequests();
                }
            } catch (error) {
                console.error("Error denying request:", error);
                alert("Unable to deny request.");
            }
        });

        if (request.Status === "Pending") {
            pendingDiv.appendChild(card);

        } else if (request.Status === "Approved") {
            approveButton.remove();
            denyButton.remove();

            approvedDiv.appendChild(card);

        } else if (request.Status === "Denied") {
            approveButton.remove();
            denyButton.remove();

            deniedDiv.appendChild(card);
        }
    }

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
