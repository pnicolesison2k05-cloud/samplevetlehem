document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("forgotPasswordForm");
  const input = document.getElementById("recoveryInput");
  const feedback = document.getElementById("resetFeedback");
  const submitBtn = document.getElementById("btnSubmitRecovery");

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) {
      notify("warning", "Please enter your username or email first.");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Checking Account...';

    // Simulate verification delay
    setTimeout(() => {
      feedback.style.display = "block";
      feedback.textContent = `A password reset instruction link has been sent to ${val} if it exists in our system.`;
      notify("info", `Recovery instructions sent to ${val} (if the account exists).`);
      form.reset();
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Recovery Instructions';
    }, 1000);
  });
});