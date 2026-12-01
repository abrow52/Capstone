
import { db } from "./firebase.js";
import { collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc, serverTimestamp, arrayUnion} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

const currentUserID = sessionStorage.getItem("userID");

let currentUserName = "";
let activeThreadID = null;
let activeMessage = null;

const mailbox = document.getElementById("myForm");

const inboxView = document.getElementById("inboxView");
const readMessageView = document.getElementById("readMessageView");
const composeView = document.getElementById("composeView");

const mailDiv = document.getElementById("mail");
const messageDetails = document.getElementById("messageDetails");

const recipientDropdownBtn = document.getElementById("recipientDropdownBtn");
const recipientDropdownList = document.getElementById("recipientDropdownList");
const sendToAllUsers = document.getElementById("sendToAllUsers");

const sendMessageForm = document.getElementById("sendMessageForm");
const replyForm = document.getElementById("replyForm");

//get current users name
async function loadCurrentUser() {
    if (!currentUserID) {
        console.error("No logged-in user found.");
        return;
    }

    try {
        const userRef = doc(db, "userInfo", currentUserID);
        const userSnapshot = await getDoc(userRef);

        if (userSnapshot.exists()) {
            const user = userSnapshot.data();
            currentUserName = user.Name || "Employee";
        }

    } catch (error) {
        console.error("Could not load current user:", error);
    }
}

//open and close mailbox
document.getElementById("openMailbox").addEventListener("click", async () => {
    mailbox.style.display = "flex";

    showInbox();
    await loadInbox();
    await loadEmployees();
});

document.getElementById("closeMailbox").addEventListener("click", () => {
    mailbox.style.display = "none";
});


function showInbox() {
    inboxView.style.display = "block";
    readMessageView.style.display = "none";
    composeView.style.display = "none";

    activeThreadID = null;
    activeMessage = null;
}

function showReadMessage() {
    inboxView.style.display = "none";
    readMessageView.style.display = "block";
    composeView.style.display = "none";
}

function showCompose() {
    inboxView.style.display = "none";
    readMessageView.style.display = "none";
    composeView.style.display = "block";
}

document.getElementById("backToInbox").addEventListener("click", async () => {
    showInbox();
    await loadInbox();
});

document.getElementById("showCompose").addEventListener("click", () => {
    showCompose();
});

document.getElementById("backFromCompose").addEventListener("click", () => {
    showInbox();
});

//delete a message from the inbox
async function deleteMessage(messageID) {
    const confirmed = confirm(
        "Are you sure you want to delete this message from your mailbox?"
    );

    if (!confirmed) return;

    try {
        await updateDoc(doc(db, "Messages", messageID), {
            hiddenFor: arrayUnion(currentUserID)
        });

        alert("Message deleted from your mailbox.");

        await loadInbox();

        if (activeThreadID) {
            showInbox();
        }

    } catch (error) {
        console.error("Error deleting message:", error);
        alert("Could not delete this message.");
    }
}

//load messages in the inbox
async function loadInbox() {
    if (!currentUserID) return;

    mailDiv.innerHTML = "Loading messages...";

    try {
        const inboxQuery = query(
            collection(db, "Messages"),
            where("recipientId", "==", currentUserID)
        );

        const snapshot = await getDocs(inboxQuery);

        mailDiv.innerHTML = "";

        if (snapshot.empty) {
            mailDiv.textContent = "You have no messages.";
            return;
        }

        //display newest messages first
        const messages = snapshot.docs
            .filter(messageDoc => {
                const message = messageDoc.data();
                return !message.hiddenFor?.includes(currentUserID);
            })
            .sort((a, b) => {
            const dateA = a.data().createdAt?.toMillis() || 0;
            const dateB = b.data().createdAt?.toMillis() || 0;

            return dateB - dateA;
        });

        messages.forEach((messageDoc) => {
            const message = messageDoc.data();

            const preview = document.createElement("div");
            preview.classList.add("message-preview");

            if (!message.read) {
                preview.classList.add("unread");
            }

            const sender = document.createElement("p");
            sender.textContent = message.senderName || "Unknown sender";

            const subject = document.createElement("p");
            subject.textContent = message.subject || "(No subject)";

            const date = document.createElement("small");
            date.textContent = formatDate(message.createdAt);

            preview.appendChild(sender);
            preview.appendChild(subject);
            preview.appendChild(date);

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "×";
            deleteButton.classList.add("deleteMessageBtn");
            deleteButton.title = "Delete message";

            deleteButton.addEventListener("click", async (event) => {
                event.stopPropagation();
                await deleteMessage(messageDoc.id);
            });

            preview.appendChild(deleteButton);

            preview.addEventListener("click", () => {
                openMessage(messageDoc.id, message);
            });

            mailDiv.appendChild(preview);
        });

    } catch (error) {
        console.error("Error loading inbox:", error);
        mailDiv.textContent = "Could not load your messages.";
    }
}

//display message and any replies
async function openMessage(messageID, message) {
    activeThreadID = message.threadId || messageID;
    activeMessage = message;

    showReadMessage();

    messageDetails.textContent = "Loading conversation...";

    try {
        const threadQuery = query(
            collection(db, "Messages"),
            where("threadId", "==", activeThreadID),
            where("participantIds", "array-contains", currentUserID)
        );

        const snapshot = await getDocs(threadQuery);

        const messages = snapshot.docs.sort((a, b) => {
            const dateA = a.data().createdAt?.toMillis() || 0;
            const dateB = b.data().createdAt?.toMillis() || 0;

            return dateA - dateB;
        });

        messageDetails.innerHTML = "";

        messages.forEach((messageDoc) => {
            const data = messageDoc.data();

            const messageBox = document.createElement("div");
            messageBox.classList.add("messageBox");

            const sender = document.createElement("strong");
            sender.textContent = data.senderName || "Unknown sender";

            const date = document.createElement("small");
            date.textContent = formatDate(data.createdAt);

            const subject = document.createElement("h5");
            subject.textContent = data.subject || "(No subject)";

            const body = document.createElement("p");
            body.textContent = data.body || "";

            messageBox.appendChild(sender);
            messageBox.appendChild(document.createElement("br"));
            messageBox.appendChild(date);
            messageBox.appendChild(subject);
            messageBox.appendChild(body);

            messageDetails.appendChild(messageBox);
            messageDetails.appendChild(document.createElement("hr"));

            if (
                data.recipientId === currentUserID &&
                data.read === false
            ) {
                updateDoc(messageDoc.ref, { read: true })
                    .catch(error => console.error("Read status error:", error));
            }
        });

        //send the reply to the right person
        const latestMessage = messages[messages.length - 1]?.data();

        if (latestMessage) {
            const otherParticipantID = latestMessage.participantIds
                ?.find(id => id !== currentUserID);

            activeMessage = {
                ...latestMessage,
                senderId: otherParticipantID
            };
        }

    } catch (error) {
        console.error("Error opening message:", error);
        messageDetails.textContent = "Could not load this conversation.";
    }
}

//load employee list
async function loadEmployees() {
    if (!currentUserID) return;

    try {
        const employeeSnapshot = await getDocs(
            collection(db, "userInfo")
        );

        recipientDropdownList.innerHTML = "";

        employeeSnapshot.forEach((employeeDoc) => {
            if (employeeDoc.id === currentUserID) return;

            const employee = employeeDoc.data();

            const label = document.createElement("label");
            label.classList.add("recipient-option");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.classList.add("recipientCheckbox");
            checkbox.value = employeeDoc.id;

            checkbox.addEventListener("change", updateRecipientLabel);

            const name = document.createElement("span");
            name.textContent = employee.Name || "Unnamed Employee";

            label.appendChild(checkbox);
            label.appendChild(name);

            recipientDropdownList.appendChild(label);
        });

        updateRecipientLabel();

    } catch (error) {
        console.error("Could not load employees:", error);
    }
}

// Open and close the dropdown
recipientDropdownBtn.addEventListener("click", () => {
    if (sendToAllUsers.checked) return;

    recipientDropdownList.style.display =
        recipientDropdownList.style.display === "none"
            ? "block"
            : "none";
});

//display selected user in dropdown box
function updateRecipientLabel() {
    const selected = recipientDropdownList.querySelectorAll(
        ".recipientCheckbox:checked"
    );

    if (selected.length === 0) {
        recipientDropdownBtn.textContent = "Select employees";
    } else {
        const selectedNames = Array.from(selected).map(checkbox => {
            return checkbox.parentElement.querySelector("span").textContent;
        });

        recipientDropdownBtn.textContent = selectedNames.join(", ");
    }
}

//send to all users
sendToAllUsers.addEventListener("change", () => {
    recipientDropdownBtn.disabled = sendToAllUsers.checked;

    recipientDropdownList.style.display = "none";
});

//send a message
sendMessageForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const subject = document.getElementById("messageSubject").value.trim();
    const body = document.getElementById("messageBody").value.trim();

    if (!subject || !body) {
        alert("Please complete all fields.");
        return;
    }

    let recipientIDs = [];

    try {
        // Send to all employees
        if (sendToAllUsers.checked) {
            const employeeSnapshot = await getDocs(
                collection(db, "userInfo")
            );
        
            recipientIDs = employeeSnapshot.docs
                .map(employeeDoc => employeeDoc.id)
                .filter(id => id !== currentUserID);
        
        } else {
            recipientIDs = Array.from(
                recipientDropdownList.querySelectorAll(
                    ".recipientCheckbox:checked"
                )
            ).map(checkbox => checkbox.value);
        }

        if (recipientIDs.length === 0) {
            alert("Please select at least one employee.");
            return;
        }

        // Create a separate message for each recipient
        for (const recipientID of recipientIDs) {
            const messageRef = doc(collection(db, "Messages"));

            await setDoc(messageRef, {
                senderId: currentUserID,
                recipientId: recipientID,
                participantIds: [currentUserID, recipientID],
                senderName: currentUserName,
                subject: subject,
                body: body,
                createdAt: serverTimestamp(),
                read: false,
                threadId: messageRef.id
            });
        }

        alert(`Message successfully sent to ${recipientIDs.length} employee(s)!`);

        sendMessageForm.reset();
        recipientDropdownList.querySelectorAll(
            ".recipientCheckbox"
        ).forEach(checkbox => {
            checkbox.checked = false;
        });

        recipientDropdownBtn.disabled = false;
        recipientDropdownList.style.display = "none";

        updateRecipientLabel();
        showInbox();
        await loadInbox();
        await loadEmployees();

    } catch (error) {
        console.error("Error sending messages:", error);
        alert("There was a problem sending the messages: " + error.message);
    }
});

//reply to a message
replyForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!activeThreadID || !activeMessage) return;

    const body = document.getElementById("replyBody").value.trim();

    if (!body) return;

    const recipientID = activeMessage.senderId;

    if (recipientID === currentUserID) {
        alert("There is no other recipient to reply to.");
        return;
    }

    try {
        const replyRef = doc(collection(db, "Messages"));

        await setDoc(replyRef, {
            senderId: currentUserID,
            recipientId: recipientID,
            participantIds: [currentUserID, recipientID],
            senderName: currentUserName,
            subject: activeMessage.subject || "Re: Message",
            body: body,
            createdAt: serverTimestamp(),
            read: false,
            threadId: activeThreadID
        });

        document.getElementById("replyBody").value = "";

        await openMessage(replyRef.id, {
            threadId: activeThreadID
        });

    } catch (error) {
        console.error("Error sending reply:", error);
        alert("Could not send reply: " + error.message);
    }
});

//need to change
function formatDate(timestamp) {
    if (!timestamp) return "";

    return timestamp.toDate().toLocaleString();
}

await loadCurrentUser();
