export function dashboardGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 15) return 'Good Afternoon';
  if (hour >= 15 && hour < 19) return 'Good Evening';
  return 'Good Night';
}

export function nextGreetingDelay(now: Date): number {
  for (const hour of [5, 12, 15, 19]) {
    const boundary = new Date(now);
    boundary.setHours(hour, 0, 0, 0);
    if (boundary.getTime() > now.getTime()) return boundary.getTime() - now.getTime();
  }
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(5, 0, 0, 0);
  return tomorrow.getTime() - now.getTime();
}
