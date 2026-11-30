package com.smcall.app

/**
 * Client-side validation for group chat creation.
 *
 * Firestore Rules independently enforce the 2–20 member boundary and
 * membership-only message access. Invited UIDs are also checked against
 * their public profile documents before a group is created.
 */
internal object GroupChatPolicy {
    const val MIN_MEMBERS = 2
    const val MAX_MEMBERS = 20
    const val MAX_NAME_LENGTH = 80

    fun isValidGroupName(name: String): Boolean =
        name.trim().length in 1..MAX_NAME_LENGTH

    fun isValidMemberCount(count: Int): Boolean =
        count in MIN_MEMBERS..MAX_MEMBERS

    fun invitees(raw: String, creatorUid: String): List<String> =
        raw.split(Regex("[,;\\s]+"))
            .map(String::trim)
            .filter(String::isNotEmpty)
            .distinct()
            .filter { it != creatorUid }

    fun members(creatorUid: String, rawInvitees: String): List<String> =
        (listOf(creatorUid) + invitees(rawInvitees, creatorUid)).distinct()
}
