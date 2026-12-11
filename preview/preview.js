for (const checker of document.querySelectorAll('[data-pin-check]')) {
  const input = checker.querySelector('input');
  const button = checker.querySelector('button');
  const result = checker.querySelector('[data-pin-message]');

  async function checkPin() {
    const pin = input.value.trim();
    if (!/^[1-9]\d{5}$/.test(pin)) {
      result.textContent = 'Enter a valid 6-digit PIN code.';
      return;
    }
    button.disabled = true;
    try {
      const response = await fetch('/preview/delivery?pin=' + encodeURIComponent(pin));
      if (!response.ok) throw new Error();
      const delivery = await response.json();
      result.textContent = delivery.available
        ? 'Sample delivery available · ' + delivery.days
        : 'This PIN code is outside the sample delivery area.';
    } catch {
      result.textContent = 'Delivery could not be checked. Try again.';
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener('click', checkPin);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      checkPin();
    }
  });
}
