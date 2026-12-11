export const headers = [
  '学号', '姓名', '性别', '院系', '专业', '班级', '所在年级', '学生类别',
  '民族', '政治面貌', '生源地省份', '生源地市区', '生源地县', '是否在校生', '学籍照片',
];

export const normalize = (value) => value.normalize('NFKC').trim();
export const classKey = (student) => JSON.stringify([student.values[3], student.values[4], student.values[5]]);
export const className = (student) => {
  const major = student.values[4].trim();
  const name = student.values[5].trim();
  return name.startsWith(major) ? name : `${major}${name}`;
};

export function classesOf(students) {
  const classes = new Map();
  for (const student of students) {
    const key = classKey(student);
    if (classes.has(key)) continue;
    const name = className(student);
    const short = name.match(/\d+班$/u)?.[0] ?? name;
    classes.set(key, { key, name, short, department: student.values[3] });
  }
  const groups = [...classes.values()];
  return groups.map((group) => ({
    ...group,
    label: groups.some((other) => other !== group && other.short === group.short)
      ? groups.some((other) => other !== group && other.name === group.name)
        ? `${group.department} · ${group.name}` : group.name
      : group.short,
  }));
}

export function orderedStudents(state) {
  return state.students.filter((student) => (!state.group || state.group === classKey(student))
    && (!state.unlearned || !student.mastered));
}

export function requeue(state, keep = null) {
  const queue = orderedStudents(state).map((student) => student.id);
  if (state.random) {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  return { ...state, queue, position: Math.max(0, queue.indexOf(keep)) };
}

export function replaceRoster(state, students) {
  const previous = new Map(state.students.map((student) => [student.id, student]));
  return requeue({
    students: students.map((student) => ({
      ...student,
      starred: previous.get(student.id)?.starred ?? false,
      mastered: previous.get(student.id)?.mastered ?? false,
    })),
    group: '', unlearned: false, random: false,
  });
}
