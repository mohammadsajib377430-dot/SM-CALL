package com.smcall.app

/**
 * Client-side normalization for group invitation input.
 *
 * Firestore Rules are authoritative: a group starts with its creator only,
 * invitation documents are private to each invitee, and membership changes
 * require the invitee's atomic acceptance batch.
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
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
            .filter { it != creatorUid }

    fun members(creatorUid: String, rawInvitees: String): List<String> =
        (listOf(creatorUid) + invitees(rawInvitees, creatorUid)).distinct()
}
