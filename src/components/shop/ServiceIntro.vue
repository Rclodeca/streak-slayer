<script setup lang="ts">
// The top of an upgrade popup: the service's seal and the one line saying
// what it does (docs/mockups/service-popups.html). `seal` is the file in
// sprites/services/.
defineProps<{ seal: string }>();
const baseUrl = import.meta.env.BASE_URL;
</script>

<template>
  <div class="service-what">
    <img class="service-seal" :src="`${baseUrl}sprites/services/${seal}.png`" alt="" />
    <p><slot /></p>
  </div>
</template>

<style scoped>
.service-what {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 12px;
}

/* The 32x32 seal at 2 CSS px per art pixel. */
.service-seal {
  flex: none;
  width: 64px;
  height: 64px;
  image-rendering: pixelated;
}

p {
  margin: 0;
}
</style>
