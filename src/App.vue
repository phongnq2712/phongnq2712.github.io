<template>
  <div>
    <h1>Weather, Currency & Notes App</h1>
    <h3>***Github Actions CI/CD - build automatically***</h3>
    <div class="tabs">
      <div :class="['tab', currentTab === 'weather' && 'active']" @click="currentTab = 'weather'">Weather</div>
      <div :class="['tab', currentTab === 'currency' && 'active']" @click="currentTab = 'currency'">Currency</div>
      <div :class="['tab', currentTab === 'technotes' && 'active']" @click="currentTab = 'technotes'">Notes</div>
    </div>

    <WeatherWidget v-if="currentTab === 'weather'" />
    <CurrencyConverter v-if="currentTab === 'currency'" />
    <TechNotes v-if="currentTab === 'technotes'" />
  </div>
</template>

<script>
import WeatherWidget from './components/WeatherWidget.vue';
import CurrencyConverter from './components/CurrencyConverter.vue';
import TechNotes from './components/TechNotes.vue';

export default {
  components: { WeatherWidget, CurrencyConverter, TechNotes },
  data() {
    return {
      currentTab: 'weather'
    };
  }
};
</script>
