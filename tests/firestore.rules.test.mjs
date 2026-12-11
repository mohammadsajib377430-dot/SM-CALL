import { readFile } from "node:fs/promises";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";

const projectId = "demo-sm-call";
let testEnv;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

function userDb(uid) {
  return testEnv.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    email_verified: true
  }).firestore();
}

function unverifiedUserDb(uid) {
  return testEnv.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    email_verified: false
  }).firestore();
}

function phoneUserDb(uid) {
  return testEnv.authenticatedContext(uid, {
    phone_number: "+8801712345678"
  }).firestore();
}

function chatData(members, type = "group", name = "Test group") {
  const data = {
    members,
    type,
    createdAt: serverTimestamp()
  };
  if (type === "group") data.name = name;
  return data;
}

async function seedPublicProfiles(uids) {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const uid of uids) {
      await setDoc(doc(db, "users", uid), {
        uid,
        name: uid,
        emailVerified: true,
        updatedAt: serverTimestamp()
      });
    }
  });
}

async function createGroup(db, creatorUid, chatId, invitees, name = "Test group") {
  const batch = writeBatch(db);
  batch.set(doc(db, "chats", chatId), {
    name,
    members: [creatorUid],
    type: "group",
    createdBy: creatorUid,
    invitedUids: invitees,
    createdAt: serverTimestamp()
  });
  for (const inviteeUid of invitees) {
    batch.set(doc(db, "groupInvitations", inviteeUid, "items", chatId), {
      chatId,
      groupName: name,
      inviterUid: creatorUid,
      inviteeUid,
      status: "pending",
      createdAt: serverTimestamp()
    });
  }
  await batch.commit();
}

test("an unverified account cannot access Firestore", async () => {
  const pending = unverifiedUserDb("pending");
  await assertFails(getDoc(doc(pending, "users", "someone")));
  await assertFails(setDoc(doc(pending, "users", "pending"), {
    uid: "pending", name: "Pending", emailVerified: false, updatedAt: serverTimestamp()
  }));
});

test("a signed-in user can create and read their own public profile", async () => {
  const alice = userDb("alice");
  const profile = doc(alice, "users", "alice");

  await assertSucceeds(setDoc(profile, {
    uid: "alice",
    name: "Alice",
    emailVerified: true,
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(getDoc(profile));
});

test("a Firebase Phone Auth user can create a phone-verified profile and use chats", async () => {
  const phoneUser = phoneUserDb("phone-user");

  await assertSucceeds(setDoc(doc(phoneUser, "users", "phone-user"), {
    uid: "phone-user",
    name: "Phone User",
    phoneVerified: true,
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(setDoc(doc(phoneUser, "chats", "phone-chat"), {
    members: ["phone-user", "friend"],
    type: "personal",
    createdAt: serverTimestamp()
  }));

  await assertSucceeds(addDoc(collection(phoneUser, "chats", "phone-chat", "messages"), {
    sender: "phone-user",
    text: "Phone-authenticated message",
    createdAt: serverTimestamp()
  }));

  await assertSucceeds(setDoc(doc(phoneUser, "callRooms", "phone-call"), {
    hostUid: "phone-user",
    targetUid: "friend",
    members: ["phone-user"],
    callType: "video",
    status: "ringing",
    maxParticipants: 5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
});

test("a phone account cannot claim email verification in its public profile", async () => {
  const phoneUser = phoneUserDb("phone-user");
  await assertFails(setDoc(doc(phoneUser, "users", "phone-user"), {
    uid: "phone-user",
    name: "Phone User",
    emailVerified: true,
    updatedAt: serverTimestamp()
  }));
});

test("another signed-in user can look up a public profile but cannot list profiles", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");

  await assertSucceeds(setDoc(doc(alice, "users", "alice"), {
    uid: "alice",
    name: "Alice",
    emailVerified: true,
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(getDoc(doc(bob, "users", "alice")));
  await assertFails(getDocs(collection(bob, "users")));
});

test("only the owner can read a private phone-number document", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  const privateProfile = doc(alice, "privateUsers", "alice");

  await assertSucceeds(setDoc(privateProfile, {
    uid: "alice",
    phone: "+8801712345678",
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(getDoc(doc(alice, "privateUsers", "alice")));
  await assertFails(getDoc(doc(bob, "privateUsers", "alice")));
  await assertFails(getDocs(collection(bob, "privateUsers")));
});

test("a new group starts with its creator and creates a private pending invitation", async () => {
  const alice = userDb("alice");
  await seedPublicProfiles(["bob"]);

  await assertSucceeds(createGroup(alice, "alice", "group-2", ["bob"]));
  await assertSucceeds(getDoc(doc(alice, "chats", "group-2")));
  await assertSucceeds(getDoc(doc(userDb("bob"), "groupInvitations", "bob", "items", "group-2")));
  await assertFails(getDoc(doc(userDb("bob"), "chats", "group-2")));
});

test("a group with 20 total members can be invited in one atomic batch", async () => {
  const alice = userDb("alice");
  const invitees = Array.from({ length: 19 }, (_, i) => `member-${i + 1}`);
  await seedPublicProfiles(invitees);

  await assertSucceeds(createGroup(alice, "alice", "group-20", invitees));
  const group = await getDoc(doc(alice, "chats", "group-20"));
  assert.deepEqual(group.data().members, ["alice"]);
  assert.equal(group.data().invitedUids.length, 19);
});

test("a group with no invitees is rejected", async () => {
  const alice = userDb("alice");
  await assertFails(setDoc(doc(alice, "chats", "group-1"), {
    name: "Empty group",
    members: ["alice"],
    type: "group",
    createdBy: "alice",
    invitedUids: [],
    createdAt: serverTimestamp()
  }));
});

test("a group with 20 invitees (21 total people) is rejected", async () => {
  const alice = userDb("alice");
  const invitees = Array.from({ length: 20 }, (_, i) => `member-${i + 1}`);
  await seedPublicProfiles(invitees);

  await assertFails(createGroup(alice, "alice", "group-21", invitees));
});

test("a user cannot create a chat that does not include themselves", async () => {
  const alice = userDb("alice");

  await assertFails(setDoc(
    doc(alice, "chats", "not-my-chat"),
    chatData(["bob", "carol"])
  ));
});

test("only accepted group members can read or send group messages", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  const mallory = userDb("mallory");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "members-only", ["bob"]));

  await assertSucceeds(addDoc(collection(alice, "chats", "members-only", "messages"), {
    sender: "alice",
    text: "Hello",
    createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(bob, "chats", "members-only", "messages"), {
    sender: "bob",
    text: "I have not accepted yet",
    createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(mallory, "chats", "members-only", "messages"), {
    sender: "mallory",
    text: "I am not invited",
    createdAt: serverTimestamp()
  }));
});

test("a member query is allowed and a broad chat-list query is rejected", async () => {
  const alice = userDb("alice");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "query-test", ["bob"]));

  await assertSucceeds(getDocs(query(
    collection(alice, "chats"),
    where("members", "array-contains", "alice")
  )));
  await assertFails(getDocs(collection(alice, "chats")));
});

test("group membership cannot be changed without the invitee acceptance batch", async () => {
  const alice = userDb("alice");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "immutable-chat", ["bob"]));

  const chatRef = doc(alice, "chats", "immutable-chat");
  await assertFails(updateDoc(chatRef, { members: ["alice", "mallory"] }));

  const messageRef = doc(alice, "chats", "immutable-chat", "messages", "message-1");
  await assertSucceeds(setDoc(messageRef, {
    sender: "alice",
    text: "Original",
    createdAt: serverTimestamp()
  }));
  await assertFails(updateDoc(messageRef, { text: "Edited" }));
});

test("the invited user can accept and join atomically", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "accept-group", ["bob"]));

  const batch = writeBatch(bob);
  batch.update(
    doc(bob, "groupInvitations", "bob", "items", "accept-group"),
    { status: "accepted", respondedAt: serverTimestamp() }
  );
  batch.update(
    doc(bob, "chats", "accept-group"),
    { members: ["alice", "bob"] }
  );
  await assertSucceeds(batch.commit());

  await assertSucceeds(getDoc(doc(bob, "chats", "accept-group")));
  await assertSucceeds(addDoc(collection(bob, "chats", "accept-group", "messages"), {
    sender: "bob",
    text: "I accepted the invitation",
    createdAt: serverTimestamp()
  }));
});

test("only the addressed invitee can read, list, or respond to an invitation", async () => {
  const alice = userDb("alice");
  const mallory = userDb("mallory");
  const bob = userDb("bob");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "private-invite", ["bob"]));

  await assertSucceeds(getDocs(collection(bob, "groupInvitations", "bob", "items")));
  await assertFails(getDoc(doc(mallory, "groupInvitations", "bob", "items", "private-invite")));
  await assertFails(getDocs(collection(mallory, "groupInvitations", "bob", "items")));
  await assertFails(updateDoc(
    doc(mallory, "groupInvitations", "bob", "items", "private-invite"),
    { status: "accepted", respondedAt: serverTimestamp() }
  ));
});

test("an inviter cannot forge acceptance or directly add an invitee", async () => {
  const alice = userDb("alice");
  await seedPublicProfiles(["bob"]);

  const forged = writeBatch(alice);
  forged.set(doc(alice, "chats", "forged-group"), {
    name: "Forged",
    members: ["alice"],
    type: "group",
    createdBy: "alice",
    invitedUids: ["bob"],
    createdAt: serverTimestamp()
  });
  forged.set(doc(alice, "groupInvitations", "bob", "items", "forged-group"), {
    chatId: "forged-group",
    groupName: "Forged",
    inviterUid: "alice",
    inviteeUid: "bob",
    status: "accepted",
    createdAt: serverTimestamp()
  });
  await assertFails(forged.commit());

  await assertSucceeds(createGroup(alice, "alice", "direct-add", ["bob"]));
  await assertFails(updateDoc(doc(alice, "chats", "direct-add"), {
    members: ["alice", "bob"]
  }));
});

test("a missing public profile cannot receive a group invitation", async () => {
  const alice = userDb("alice");
  await assertFails(createGroup(alice, "alice", "missing-profile", ["not-registered"]));
});

test("declining an invitation never grants chat or message access", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "declined-group", ["bob"]));

  await assertSucceeds(updateDoc(
    doc(bob, "groupInvitations", "bob", "items", "declined-group"),
    { status: "declined", respondedAt: serverTimestamp() }
  ));
  await assertFails(getDoc(doc(bob, "chats", "declined-group")));
  await assertFails(getDocs(collection(bob, "chats", "declined-group", "messages")));
});

test("public profile documents cannot store email addresses", async () => {
  const alice = userDb("alice");
  await assertFails(setDoc(doc(alice, "users", "alice"), {
    uid: "alice",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
    updatedAt: serverTimestamp()
  }));
});

test("verified users can join a call room by its private room ID, up to five participants", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  const roomRef = doc(alice, "callRooms", "private-room-id");

  await assertSucceeds(setDoc(roomRef, {
    hostUid: "alice",
    targetUid: "bob",
    members: ["alice"],
    callType: "audio",
    status: "ringing",
    maxParticipants: 5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  // The host and explicitly invited target can read the room by ID.
  await assertSucceeds(getDoc(doc(alice, "callRooms", "private-room-id")));
  await assertSucceeds(getDoc(doc(bob, "callRooms", "private-room-id")));

  // A different verified user cannot read the room even if they know its ID.
  const mallory = userDb("mallory");
  await assertFails(getDoc(doc(mallory, "callRooms", "private-room-id")));
  await assertFails(getDocs(collection(bob, "callRooms")));

  await assertSucceeds(updateDoc(doc(bob, "callRooms", "private-room-id"), {
    members: ["alice", "bob"],
    status: "active",
    updatedAt: serverTimestamp()
  }));
});

test("a sixth participant cannot join a full call room", async () => {
  const roomId = "full-room";
  const members = ["alice", "bob", "carol", "dave", "erin"];
  const alice = userDb("alice");
  const roomRef = doc(alice, "callRooms", roomId);

  // The host creates the room alone, then each verified invitee joins in turn.
  await assertSucceeds(setDoc(roomRef, {
    hostUid: "alice",
    targetUid: "bob",
    members: ["alice"],
    callType: "video",
    status: "ringing",
    maxParticipants: 5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  for (const uid of members.slice(1)) {
    const db = userDb(uid);
    await assertSucceeds(updateDoc(doc(db, "callRooms", roomId), {
      members: members.slice(0, members.indexOf(uid) + 1),
      status: "active",
      updatedAt: serverTimestamp()
    }));
  }

  const mallory = userDb("mallory");
  await assertFails(updateDoc(doc(mallory, "callRooms", roomId), {
    members: [...members, "mallory"],
    status: "active",
    updatedAt: serverTimestamp()
  }));
});

test("the last call-room participant can end the room but cannot alter host or call type", async () => {
  const alice = userDb("alice");
  const roomRef = doc(alice, "callRooms", "end-room");
  await assertSucceeds(setDoc(roomRef, {
    hostUid: "alice",
    targetUid: "bob",
    members: ["alice"],
    callType: "video",
    status: "ringing",
    maxParticipants: 5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(updateDoc(roomRef, {
    members: [],
    status: "ended",
    endedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(roomRef, {
    hostUid: "mallory",
    updatedAt: serverTimestamp()
  }));
});


test("an accepted invitation cannot be accepted a second time", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "single-use-invite", ["bob"]));

  const invitationRef = doc(bob, "groupInvitations", "bob", "items", "single-use-invite");
  const chatRef = doc(bob, "chats", "single-use-invite");

  const firstAcceptance = writeBatch(bob);
  firstAcceptance.update(invitationRef, {
    status: "accepted",
    respondedAt: serverTimestamp()
  });
  firstAcceptance.update(chatRef, {
    members: ["alice", "bob"]
  });
  await assertSucceeds(firstAcceptance.commit());

  const secondAcceptance = writeBatch(bob);
  secondAcceptance.update(invitationRef, {
    status: "accepted",
    respondedAt: serverTimestamp()
  });
  secondAcceptance.update(chatRef, {
    members: ["alice", "bob", "bob"]
  });
  await assertFails(secondAcceptance.commit());
});

test("a declined invitation cannot later be accepted", async () => {
  const alice = userDb("alice");
  const bob = userDb("bob");
  await seedPublicProfiles(["bob"]);
  await assertSucceeds(createGroup(alice, "alice", "decline-is-final", ["bob"]));

  const invitationRef = doc(bob, "groupInvitations", "bob", "items", "decline-is-final");
  await assertSucceeds(updateDoc(invitationRef, {
    status: "declined",
    respondedAt: serverTimestamp()
  }));

  const attemptedAcceptance = writeBatch(bob);
  attemptedAcceptance.update(invitationRef, {
    status: "accepted",
    respondedAt: serverTimestamp()
  });
  attemptedAcceptance.update(doc(bob, "chats", "decline-is-final"), {
    members: ["alice", "bob"]
  });
  await assertFails(attemptedAcceptance.commit());
});
