//js functions used in multiple places

//weekdays
export const weekdays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

export const weekdayOffsets = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6
};

//unhide forms
export function showForm(elementID){
    const form = document.getElementById(elementID);
    form.style.display = "block";
}
//hide forms
export function hideForm(elementID){
    const form = document.getElementById(elementID);
    form.style.display = "none";
}

//two weeks out rule
export function getMinimumRequestDate(days = 14) {
    const minDate = new Date();

    minDate.setHours(0, 0, 0, 0);
    minDate.setDate(minDate.getDate() + days);

    const year = minDate.getFullYear();
    const month = String(minDate.getMonth() + 1).padStart(2, "0");
    const day = String(minDate.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

export function isRequestDateValid(dateString, days = 14) {
    if (!dateString) return false;

    return dateString >= getMinimumRequestDate(days);
}

//time coverting & formating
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

//formating shift times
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

//checking time off

function getDocumentId(reference) {
    if (!reference) return null;

    if (typeof reference === "string") {
        return reference.split("/").pop();
    }

    if (typeof reference.path === "string") {
        return reference.path.split("/").pop();
    }

    return reference.id || null;
}

export function hasApprovedTimeOff(employeeID, shiftEvent, timeOffRecords) {
    if (!shiftEvent || !Array.isArray(timeOffRecords)) {
        return false;
    }

    let shiftDate = shiftEvent.date;

    if (typeof shiftDate?.format === "function") {
        shiftDate = shiftDate.format("YYYY-MM-DD");
    } else if (shiftDate instanceof Date) {
        const year = shiftDate.getFullYear();
        const month = String(shiftDate.getMonth() + 1).padStart(2, "0");
        const day = String(shiftDate.getDate()).padStart(2, "0");
        shiftDate = `${year}-${month}-${day}`;
    }

    const shiftStart = timeToMinutes(shiftEvent.shiftStart);
    const shiftEnd = timeToMinutes(shiftEvent.shiftEnd);

    return timeOffRecords.some(record => {
        if (record.Approved !== true) return false;

        // match the time-off record to the employee
        if (getDocumentId(record.id) !== employeeID) {
            return false;
        }

        const startDate = record.StartDayTime;
        const endDate = record.EndDayTime;

        if (!startDate || !endDate || !shiftDate) return false;

        if (shiftDate < startDate || shiftDate > endDate) {
            return false;
        }

        //no times means time off applies to the whole day
        if (!record.StartTime || !record.EndTime) {
            return true;
        }

        const timeOffStart = timeToMinutes(record.StartTime);
        const timeOffEnd = timeToMinutes(record.EndTime);

        if (
            !Number.isFinite(timeOffStart) ||
            !Number.isFinite(timeOffEnd) ||
            !Number.isFinite(shiftStart) ||
            !Number.isFinite(shiftEnd)
        ) {
            return true;
        }

        // check for overlap
        return shiftStart < timeOffEnd && timeOffStart < shiftEnd;
    });
}
