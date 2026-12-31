<script setup lang="ts">
/**
 * The owner's picture beside the menu's GitHub row. Glass exports `Avatar` from
 * its root barrel alone, and the barrel names every glass component, so one
 * import of it here put all of them in the page's first load. This is its own
 * chunk, fetched when the menu is opened.
 */
import { Avatar, AvatarFallback, AvatarImage } from "@mkbabb/glass-ui";
</script>

<template>
    <Avatar decorative class="w-7 h-7">
        <AvatarImage src="https://avatars.githubusercontent.com/u/2848617?v=4" referrer-policy="no-referrer"></AvatarImage>
        <AvatarFallback>MB</AvatarFallback>
    </Avatar>
</template>
