export class RetargetError extends Error {
  constructor(issues) {
    super(issues.length > 1 ? `${issues[0].message} 等 ${issues.length} 项问题。` : issues[0].message);
    this.name = 'RetargetError';
    this.issues = issues;
  }
}
