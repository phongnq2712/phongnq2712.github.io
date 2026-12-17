<template>
  <div class="converter">
    <label for="amount">Amount</label>
    <div class="row">
      <input id="amount" type="number" v-model="amount" placeholder="Enter amount" @keyup.enter="convertCurrency" />
      <select v-model="currency" aria-label="Currency">
        <option value="CAD">🇨🇦 CAD</option>
        <option value="USD">🇺🇸 USD</option>
        <option value="AUD">🇦🇺 AUD</option>
        <option value="NZD">🇳🇿 NZD</option>
      </select>
    </div>

    <button class="primary" @click="convertCurrency">Convert to VND</button>

    <div v-if="result" id="conversion-result">{{ result }}</div>
  </div>
</template>

<script>
export default {
  name: "CurrencyConverter",
  data() {
    return {
      amount: '',
      currency: 'CAD',
      result: '',
      currencyAPIKey: 'cbf6f683bd10c0457fe9f089'
    };
  },
  methods: {
    async convertCurrency() {
      if (!this.amount || this.amount <= 0) {
        this.result = "Please enter a valid amount.";
        return;
      }

      const url = `https://v6.exchangerate-api.com/v6/${this.currencyAPIKey}/latest/${this.currency}`;

      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Currency data not found');
        const data = await response.json();

        const rate = data.conversion_rates.VND;
        const converted = (this.amount * rate).toFixed(2);
        this.result = `${this.amount} ${this.currency} = ${converted} VND`;
      } catch (error) {
        this.result = "Error fetching exchange rates.";
      }
    }
  }
};
</script>

<style scoped>
.converter {
  max-width: 460px;
  margin: 0 auto;
  padding: 28px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  backdrop-filter: blur(10px);
}
label {
  display: block;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 14px;
}
.row {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
}
.row input { flex: 1; min-width: 0; padding: 12px 14px; }
.row select { padding: 12px; }
.converter > button { width: 100%; padding: 12px; }
#conversion-result {
  margin-top: 20px;
  padding: 16px;
  text-align: center;
  font-size: 20px;
  font-weight: 600;
  border-radius: 12px;
  border: 1px solid rgba(34, 211, 238, 0.35);
  background: rgba(34, 211, 238, 0.08);
}
</style>
