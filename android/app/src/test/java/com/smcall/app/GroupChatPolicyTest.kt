package com.smcall.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GroupChatPolicyTest {
    @Test
    fun acceptsMinimumAndMaximumGroupSizes() {
        assertTrue(GroupChatPolicy.isValidMemberCount(2))
        assertTrue(GroupChatPolicy.isValidMemberCount(20))
    }

    @Test
    fun rejectsGroupSizesOutsideFirestoreRulesBoundary() {
        assertFalse(GroupChatPolicy.isValidMemberCount(1))
        assertFalse(GroupChatPolicy.isValidMemberCount(21))
        assertFalse(GroupChatPolicy.isValidMemberCount(0))
    }

    @Test
    fun inviteesAreTrimmedDeduplicatedAndCreatorIsNotRepeated() {
        assertEquals(
            listOf("friend-a", "friend-b"),
            GroupChatPolicy.invitees(" friend-a, friend-b\nfriend-a, creator ", "creator")
        )
    }

    @Test
    fun creatorIsIncludedExactlyOnceInMembers() {
        assertEquals(
            listOf("creator", "friend-a", "friend-b"),
            GroupChatPolicy.members("creator", "friend-a,friend-b,creator,friend-a")
        )
    }

    @Test
    fun groupNameMustContainOneToEightyNonWhitespaceCharacters() {
        assertFalse(GroupChatPolicy.isValidGroupName("   "))
        assertTrue(GroupChatPolicy.isValidGroupName("Friends"))
        assertTrue(GroupChatPolicy.isValidGroupName("x".repeat(80)))
        assertFalse(GroupChatPolicy.isValidGroupName("x".repeat(81)))
    }
}
