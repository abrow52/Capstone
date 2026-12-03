import {db} from "./firebase.js";
import {collection, getDocs, getDoc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { formatShiftTime, timeToMinutes, weekdayOffsets } from "./utilities.js";

const currentUserName = sessionStorage.getItem("Name");
const currentTitle = sessionStorage.getItem("Title");

if (currentTitle === "Manager") {
    const managerLink = document.getElementById("managerLink");
    const postShiftButton = document.getElementById("postShiftButton");

    if (managerLink) {
        managerLink.style.display = "block";
    }

    if (postShiftButton) {
        postShiftButton.style.display = "block";
    }
}

if (currentUserName) {
  //display the username on the home page
  document.getElementById("welcomeUsername").textContent = currentUserName;
}

//this is a template i found
!function() {

  var today = moment();

  function Calendar(selector, events) {
    this.el = document.querySelector(selector);
    this.events = events;
    this.current = moment();
    this.calendarPeriod = 'day';
    this.view = 'list';
    this.draw();
  }

  Calendar.prototype.draw = function(skipAnimation = false) {
    if (skipAnimation) {
        this.el.classList.add('no-redraw-animation');
    }

    this.el.classList.toggle(
      'list-view',
      this.view === 'list'
    );

    this.drawHeader();
  
    if (this.view === 'list') {
      if (this.month) {
        this.month.remove();
        this.month = null;
      }
  
      if (this.weekHeader) {
        this.weekHeader.remove();
        this.weekHeader = null;
      }
  
      this.week = null;
      this.drawAgenda();
  
    } else {
      // Remove the agenda when returning to calendar mode
      if (this.agenda) {
        this.agenda.remove();
        this.agenda = null;
      }
  
      if (this.calendarPeriod === 'month') {
        this.drawWeekHeader();
        this.drawMonth();
      } else {
        if (this.month) {
          this.month.remove();
          this.month = null;
        }
  
        if (this.weekHeader) {
          this.weekHeader.remove();
          this.weekHeader = null;
        }

        if (this.calendarPeriod === 'week') {
          this.drawWeekHeader();
        }
        
  
        this.drawPeriod();
      }
    }
    if (skipAnimation) {
      requestAnimationFrame(() => {
          this.el.classList.remove('no-redraw-animation');
      });
    }
    window.dispatchEvent(new CustomEvent("calendarViewChanged", {
      detail: {
          current: this.current.clone(),
          period: this.calendarPeriod
      }
    }));
  };


  Calendar.prototype.drawHeader = function() {
    var self = this;
    if(!this.header) {
      //Create the header elements
      this.header = createElement('div', 'header');
      this.header.className = 'header';

      this.title = createElement('h1');

      var right = createElement('div', 'right');
      right.addEventListener('click', function() { self.nextMonth(); });

      var left = createElement('div', 'left');
      left.addEventListener('click', function() { self.prevMonth(); });

      //Append the Elements
      this.header.appendChild(this.title); 
      this.header.appendChild(right);
      this.header.appendChild(left);
      this.el.appendChild(this.header);
    }

    if (this.calendarPeriod === 'day') {
      this.title.textContent = this.current.format('dddd, MMMM D, YYYY');
    
    } else if (this.calendarPeriod === 'week') {
      const start = this.current.clone().startOf('week');
      const end = this.current.clone().endOf('week');
    
      this.title.textContent =
        `${start.format('MMM D')} – ${end.format('MMM D, YYYY')}`;
    
    } else {
      this.title.textContent = this.current.format('MMMM YYYY');
    }
  }

  Calendar.prototype.drawWeekHeader = function() {
    if (!this.weekHeader) {
        // Create the weekday header container
        this.weekHeader = createElement('div', 'weekHeader');

        // Weekday names
        var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        // Create each weekday column
        days.forEach(function(day) {
            var dayElement = createElement('div', 'weekday');
            dayElement.textContent = day;
            this.weekHeader.appendChild(dayElement);
        }, this);

        // Add the weekday row to the calendar
        this.el.appendChild(this.weekHeader);
    }
};

  Calendar.prototype.drawMonth = function() {
    var self = this;
    
    if(this.month) {
      this.oldMonth = this.month;
      this.oldMonth.className = 'month out ' + (self.next ? 'next' : 'prev');
      this.oldMonth.addEventListener('webkitAnimationEnd', function() {
        self.oldMonth.parentNode.removeChild(self.oldMonth);
        self.month = createElement('div', 'month');
        self.backFill();
        self.currentMonth();
        self.fowardFill();
        self.el.appendChild(self.month);
        window.setTimeout(function() {
          self.month.className = 'month in ' + (self.next ? 'next' : 'prev');
        }, 16);
      });
    } else {
        this.month = createElement('div', 'month');
        this.el.appendChild(this.month);
        this.backFill();
        this.currentMonth();
        this.fowardFill();
        this.month.className = 'month new';
    }
  }

  Calendar.prototype.drawPeriod = function() {
    this.month = createElement(
      'div',
      `month new ${this.calendarPeriod}-period`
    );
  
    this.el.appendChild(this.month);
  
    this.week = null;
  
    const start = this.calendarPeriod === 'day'
      ? this.current.clone().startOf('day')
      : this.current.clone().startOf('week');
  
    const numberOfDays = this.calendarPeriod === 'day' ? 1 : 7;
  
    for (let i = 0; i < numberOfDays; i++) {
      this.drawDay(start.clone().add(i, 'days'));
    }
  };

  Calendar.prototype.backFill = function() {
    var clone = this.current.clone().startOf('month');
    var dayOfWeek = clone.day();

    if(!dayOfWeek) { return; }

    clone.subtract('days', dayOfWeek+1);

    for(var i = dayOfWeek; i > 0 ; i--) {
      this.drawDay(clone.add('days', 1));
    }
  }

  Calendar.prototype.fowardFill = function() {
    var clone = this.current.clone().endOf('month');
    var dayOfWeek = clone.day();

    if(dayOfWeek === 6) { return; }

    for(var i = dayOfWeek; i < 6 ; i++) {
      this.drawDay(clone.add('days', 1));
    }
  }

  Calendar.prototype.currentMonth = function() {
    var clone = this.current.clone().startOf('month');
  
    while (clone.month() === this.current.month()) {
      this.drawDay(clone);
      clone.add('days', 1);
    }
  }

  Calendar.prototype.getWeek = function(day) {
    if(!this.week || day.day() === 0) {
      this.week = createElement('div', 'week');
      this.month.appendChild(this.week);
    }
  }

  Calendar.prototype.drawDay = function(day) {
    var self = this;
    this.getWeek(day);

    //Outer Day
    var outer = createElement('div', this.getDayClass(day));
    outer.addEventListener('click', function() {
      self.openDay(this);
    });

    //Day Name
    var name = createElement('div', 'day-name', day.format('ddd'));

    //Day Number
    var number = createElement('div', 'day-number', day.format('DD'));


    //Events
    var events = createElement('div', 'day-events');
    this.drawEvents(day, events);

    outer.appendChild(name);
    outer.appendChild(number);
    outer.appendChild(events);
    this.week.appendChild(outer);
  }

  function handleShiftClick(event, shift) {
    event.stopPropagation();

    if (window.isScheduleMode && window.selectShiftForScheduling) {
        window.selectShiftForScheduling(shift);
    } else if (window.isShiftMode && window.selectShiftForEditing) {
        window.selectShiftForEditing(shift);
    }
  }

  Calendar.prototype.drawEvents = function(day, element) {
    if ( this.calendarPeriod !== 'month' || day.month() === this.current.month()) {
      var todaysEvents = this.events.reduce(function(memo, ev) {
        if(ev.date.isSame(day, 'day')) {
          memo.push(ev);
        }
        return memo;
      }, []);

      todaysEvents.forEach(function(ev) {
          var evSpan = createElement('div', 'calendar-event');
      
          var colorSquare = createElement(
              'span',
              'event-category ' + ev.color
          );
      
          var eventName = createElement(
              'span',
              'calendar-event-name',
              ev.eventName
          );
      
          evSpan.appendChild(colorSquare);
          evSpan.appendChild(eventName);

          evSpan.addEventListener("click", event => {
              handleShiftClick(event, ev);
          });
      
          element.appendChild(evSpan);
          evSpan.dataset.shiftKey = `${ev.date.format("YYYY-MM-DD")}|${ev.shiftID}`;
      });
    }
  }

  //draw the calendar list view
  Calendar.prototype.drawAgenda = function() {
    if (this.agenda) {
      this.agenda.remove();
    }

    this.agenda = createElement('div', 'agenda-list');

    let startDate;
    let numberOfDays;

    if (this.calendarPeriod === 'day') {
      startDate = this.current.clone().startOf('day');
      numberOfDays = 1;
    } else if (this.calendarPeriod === 'week') {
      startDate = this.current.clone().startOf('week');
      numberOfDays = 7;
    } else {
      startDate = this.current.clone().startOf('month');
      numberOfDays = this.current.daysInMonth();
    }

    for (let i = 0; i < numberOfDays; i++) {
      const day = startDate.clone().add(i, 'days');

      const row = createElement('div', 'agenda-row');

      if (day.isSame(today, 'day')) {
        row.classList.add('is-today');
        row.id = 'today-agenda-row';
      }

      // Left column: date
      const dateColumn = createElement('div', 'agenda-date');

      const weekday = createElement(
        'div',
        'agenda-weekday',
        day.format('ddd')
      );

      const dateNumber = createElement(
        'div',
        'agenda-day-number',
        day.format('D')
      );

      dateColumn.appendChild(weekday);
      dateColumn.appendChild(dateNumber);

      // Right column: events for this date
      const eventsColumn = createElement('div', 'agenda-events');

      const todaysEvents = this.events.filter(function(ev) {
        return ev.date.isSame(day, 'day');
      });

      if (todaysEvents.length === 0) {
        eventsColumn.appendChild(
          createElement('div', 'agenda-empty', 'No shifts scheduled')
        );
      } else {
        todaysEvents.forEach(function(ev) {
          const eventRow = createElement('div', 'agenda-event');

          eventRow.dataset.shiftKey =
            `${ev.date.format("YYYY-MM-DD")}|${ev.shiftID}`;

          eventRow.addEventListener("click", event => {
            handleShiftClick(event, ev);
          });

          const colorSquare = createElement(
            'span',
            'event-category ' + ev.color
          );

          const eventName = createElement(
            'span',
            'agenda-event-name',
            ev.eventName
          );

          eventRow.appendChild(colorSquare);
          eventRow.appendChild(eventName);
          eventsColumn.appendChild(eventRow);
        });
      }

      row.appendChild(dateColumn);
      row.appendChild(eventsColumn);

      this.agenda.appendChild(row);
    }

    this.el.appendChild(this.agenda);

    // make sure the current day can be seen in the window when in list view
    // not perfect but works enough
    const todayRow = this.agenda.querySelector('#today-agenda-row');

    if (todayRow) {
        const calendarRect = this.el.getBoundingClientRect();
        const todayRect = todayRow.getBoundingClientRect();

        const headerHeight = this.header
            ? this.header.offsetHeight
            : 0;

        const visibleTop = calendarRect.top + headerHeight;
        const visibleBottom = calendarRect.bottom;

        if (todayRect.bottom > visibleBottom) {
            this.el.scrollTop += todayRect.bottom - visibleBottom;
        } else if (todayRect.top < visibleTop) {
            this.el.scrollTop -= visibleTop - todayRect.top;
        }
    }
  };


  //toggle button
  Calendar.prototype.toggleView = function() {
    this.view = this.view === 'list' ? 'calendar' : 'list';

    this.el.classList.toggle(
      'list-view',
      this.view === 'list'
    );

    this.draw();
  };


  Calendar.prototype.getDayClass = function(day) {
    var classes = ['day'];
  
    if (
      this.calendarPeriod === 'month' &&
      day.month() !== this.current.month()
    ) {
      classes.push('other');
    } else if (today.isSame(day, 'day')) {
      classes.push('today');
    }
  
    return classes.join(' ');
  }

  Calendar.prototype.renderEvents = function(events, ele) {
    //Remove any events in the current details element
    var currentWrapper = ele.querySelector('.events');
    var wrapper = createElement('div', 'events in' + (currentWrapper ? ' new' : ''));

    events.forEach(function(ev) {
      var div = createElement('div', 'event');
      var square = createElement('div', 'event-category ' + ev.color);
      var span = createElement('span', '', ev.eventName);

      div.appendChild(square);
      div.appendChild(span);
      wrapper.appendChild(div);
    });

    if(!events.length) {
      var div = createElement('div', 'event empty');
      var span = createElement('span', '', 'No Events');

      div.appendChild(span);
      wrapper.appendChild(div);
    }

    if(currentWrapper) {
      currentWrapper.className = 'events out';
      currentWrapper.addEventListener('webkitAnimationEnd', function() {
        currentWrapper.parentNode.removeChild(currentWrapper);
        ele.appendChild(wrapper);
      });
      currentWrapper.addEventListener('oanimationend', function() {
        currentWrapper.parentNode.removeChild(currentWrapper);
        ele.appendChild(wrapper);
      });
      currentWrapper.addEventListener('msAnimationEnd', function() {
        currentWrapper.parentNode.removeChild(currentWrapper);
        ele.appendChild(wrapper);
      });
      currentWrapper.addEventListener('animationend', function() {
        currentWrapper.parentNode.removeChild(currentWrapper);
        ele.appendChild(wrapper);
      });
    } else {
      ele.appendChild(wrapper);
    }
  }


  Calendar.prototype.nextMonth = function() {
    if (this.calendarPeriod === 'day') {
      this.current.add(1, 'days');
    } else if (this.calendarPeriod === 'week') {
      this.current.add(1, 'weeks');
    } else {
      this.current.add(1, 'months');
    }
  
    this.next = true;
  
    if (this.onMonthChange) {
      this.onMonthChange();
    }
  
    this.draw();
  }
  
  Calendar.prototype.prevMonth = function() {
    if (this.calendarPeriod === 'day') {
      this.current.subtract(1, 'days');
    } else if (this.calendarPeriod === 'week') {
      this.current.subtract(1, 'weeks');
    } else {
      this.current.subtract(1, 'months');
    }
  
    this.next = false;
  
    if (this.onMonthChange) {
      this.onMonthChange();
    }
  
    this.draw();
  }

  window.Calendar = Calendar;

  function createElement(tagName, className, innerText) {
    var ele = document.createElement(tagName);
    if(className) {
      ele.className = className;
    }
    if(innerText) {
      ele.innderText = ele.textContent = innerText;
    }
    return ele;
  }
}();

//display shifts
export async function loadCalendarEvents() {
  const currentUserID = sessionStorage.getItem("userID");

  if (!currentUserID) {
      window.location.href = "login.html";
      return;
  }

  const showAllEmployees =
    currentTitle === "Manager" &&
    document.body.dataset.calendarView === "all";

  const snapshot = await getDocs(collection(db, "schedule"));

  //collect neccessary info
  const assignments = [];
  const shiftRefs = new Map();
  const employeeRefs = new Map();

  for (const scheduleDoc of snapshot.docs) {
      const scheduleData = scheduleDoc.data();
      const weeklySchedule = scheduleData.schedule;

      if (!weeklySchedule || !scheduleData.scheduleID) continue;

      const weekStart = moment(
          scheduleData.scheduleID,
          "YYYY-MM-DD",
          true
      );

      if (!weekStart.isValid()) continue;

      for (const [day, offset] of Object.entries(weekdayOffsets)) {
          const daySchedule = weeklySchedule[day];

          if (!daySchedule) continue;

          const shiftDate = weekStart.clone().add(offset, "days");

          for (const shift of Object.values(daySchedule)) {
              if (!shift?.Associate || !shift?.ShiftID) continue;

              // employees only load their info
              if (
                  !showAllEmployees &&
                  shift.Associate.path !== `userInfo/${currentUserID}`
              ) {
                  continue;
              }

              assignments.push({
                  shiftID: shift.ShiftID.id,
                  shiftRef: shift.ShiftID,
                  associateID: shift.Associate.id,
                  associateRef: shift.Associate,
                  date: shiftDate.clone()
              });

              shiftRefs.set(shift.ShiftID.path, shift.ShiftID);

              // manager can see all employees
              if (showAllEmployees) {
                  employeeRefs.set(
                      shift.Associate.path,
                      shift.Associate
                  );
              }
          }
      }
  }

  // get unique shift and employee docs
  const [shiftResults, employeeResults] = await Promise.all([
      Promise.all(
          Array.from(shiftRefs.entries()).map(async ([path, ref]) => {
              const doc = await getDoc(ref);
              return [path, doc];
          })
      ),

      Promise.all(
          Array.from(employeeRefs.entries()).map(async ([path, ref]) => {
              const doc = await getDoc(ref);
              return [path, doc];
          })
      )
  ]);

  const shiftDocuments = new Map(shiftResults);
  const employeeDocuments = new Map(employeeResults);

  const data = [];

  // create events/shifts
  for (const assignment of assignments) {
      const shiftDoc = shiftDocuments.get(
          assignment.shiftRef.path
      );

      if (!shiftDoc?.exists()) continue;

      const shiftDetails = shiftDoc.data();
      const shiftTime = shiftDetails.ShiftTime;

      if (!shiftTime) continue;

      if (showAllEmployees) {
          const employeeDoc = employeeDocuments.get(
              assignment.associateRef.path
          );

          const employeeName = employeeDoc?.exists()
              ? employeeDoc.data().Name || "Unknown Employee"
              : "Unknown Employee";

          data.push({
              eventName:
                  `${formatShiftTime(shiftTime.StartTime)} - ` +
                  `${formatShiftTime(shiftTime.EndTime)} - ${employeeName}`,
              calendar: "Work",
              color: "blue",
              date: assignment.date,
              employeeID: assignment.associateID,
              name: employeeName,
              shiftID: assignment.shiftID
          });
      } else {
          data.push({
              eventName:
                  `${formatShiftTime(shiftTime.StartTime)} - ` +
                  `${formatShiftTime(shiftTime.EndTime)}`,
              calendar: "Work",
              color: "orange",
              date: assignment.date
          });
      }
  }

  window.normalCalendarEvents = data;

  if (window.scheduleCalendar) {
      // refresh the existing calendar without resetting its view
      window.scheduleCalendar.events = data;
      window.scheduleCalendar.draw();
  } else {
      window.scheduleCalendar = new Calendar("#calendar", data);
  }

  const periodButtons = document.querySelectorAll(".period-btn");

  periodButtons.forEach(button => {
      if (button.dataset.listenerAdded) return;

      button.dataset.listenerAdded = "true";

      button.addEventListener("click", function() {
          const calendar = window.scheduleCalendar;

          calendar.calendarPeriod = button.dataset.period;

          // Update active button styling
          periodButtons.forEach(btn => {
              btn.classList.toggle("active", btn === button);
          });

          if (calendar.onMonthChange) {
              calendar.onMonthChange();
          }

          calendar.draw();
      });
  });

  const toggleButton = document.getElementById("calendarViewToggle");

  if (toggleButton && !toggleButton.dataset.listenerAdded) {
      toggleButton.dataset.listenerAdded = "true";

      toggleButton.addEventListener("change", function() {

          if (window.scheduleCalendar) {
              window.scheduleCalendar.toggleView();

          } else {
              console.error("scheduleCalendar is not defined!");
          }
      });
  }
}

//display open shifts
export async function loadOpenShifts() {
  const currentUserID = sessionStorage.getItem("userID");

  const snapshot = await getDocs(collection(db, "OpenShifts"));
  const scheduleSnapshot = await getDocs(collection(db, "schedule"));

  const container = document.getElementById("shiftList");

  if (!container) return;

  container.innerHTML = "";

  if (!currentUserID) {
      console.error("Could not identify the logged-in employee.");
      return;
  }

  // get all the employee's shifts
  const employeeShifts = [];

  for (const scheduleDoc of scheduleSnapshot.docs) {
      const scheduleData = scheduleDoc.data();
      const weeklySchedule = scheduleData.schedule;

      if (!weeklySchedule || !scheduleData.scheduleID) continue;

      const weekStart = moment(
          scheduleData.scheduleID,
          "YYYY-MM-DD",
          true
      );

      if (!weekStart.isValid()) continue;

      for (const [day, offset] of Object.entries(weekdayOffsets)) {
          const daySchedule = weeklySchedule[day];

          if (!daySchedule) continue;

          const shiftDate = weekStart.clone().add(offset, "days");

          for (const shift of Object.values(daySchedule)) {

              if (shift?.Associate?.path !== `userInfo/${currentUserID}` || !shift?.ShiftID) {
                  continue;
              }

              const shiftDoc = await getDoc(shift.ShiftID);

              if (!shiftDoc.exists()) continue;

              const shiftTime = shiftDoc.data().ShiftTime;

              if (!shiftTime) continue;

              employeeShifts.push({
                  date: shiftDate.format("YYYY-MM-DD"),
                  start: timeToMinutes(shiftTime.StartTime),
                  end: timeToMinutes(shiftTime.EndTime)
              });
          }
      }
  }

  // compare shifts open shifts with assigned shifts
  for (const openShiftDoc of snapshot.docs) {
      const openShift = openShiftDoc.data();

      if (!openShift.shiftID) continue;

      const shiftDate = moment(
          openShift.Date,
          "MM/DD/YYYY",
          true
      );

      if (!shiftDate.isValid()) continue;

      const shiftDoc = await getDoc(openShift.shiftID);

      if (!shiftDoc.exists()) continue;

      const shiftDetails = shiftDoc.data();
      const shiftTime = shiftDetails.ShiftTime;

      if (!shiftTime) continue;

      const openStart = timeToMinutes(shiftTime.StartTime);
      const openEnd = timeToMinutes(shiftTime.EndTime);

      if (!Number.isFinite(openStart) || !Number.isFinite(openEnd)) {
          console.warn("Invalid open shift times:", openShiftDoc.id);
          continue;
      }

      const openDate = shiftDate.format("YYYY-MM-DD");

      // check for overlapping shifts
      const hasOverlappingShift = employeeShifts.some(employeeShift => {
          if (employeeShift.date !== openDate) {
              return false;
          }

          return (openStart < employeeShift.end && openEnd > employeeShift.start);
      });

      const isManager = currentTitle === "Manager";

      // hide overlapping shifts from employees, disable button for managers
      if (hasOverlappingShift && !isManager) {
          continue;
      }

      const shiftId = shiftDoc.id;

      const formattedDate = shiftDate.format("MMMM D, YYYY");
      const startTime = formatShiftTime(shiftTime.StartTime);
      const endTime = formatShiftTime(shiftTime.EndTime);

      // Display the open shift
      container.innerHTML += `
        <div class="shiftInfo">
            <div>
                <p>Date: ${formattedDate}</p>
                <p>Time: ${startTime} - ${endTime}</p>
            </div>
            <button class="PickUpButton" type="button"
                data-date="${openShift.Date}"
                data-start="${shiftTime.StartTime}"
                data-end="${shiftTime.EndTime}"
                data-open-shift-id="${openShiftDoc.id}"
                data-shift-id="${shiftId}"
                ${isManager && hasOverlappingShift ? "disabled" : ""}
                ${isManager && hasOverlappingShift
                    ? 'title="You already have an overlapping shift."'
                    : ""}>
                ${isManager && hasOverlappingShift
                    ? "Unavailable"
                    : "Pick Up"}
            </button>
        </div>
    `;
  }
}


document.getElementById("logoutBtn").addEventListener("click", function() {

    sessionStorage.clear();

    window.location.href = "/login";

});

loadCalendarEvents();

