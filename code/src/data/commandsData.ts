export type { FlagRow, CommandCategory, CommandDoc, CommandExercise } from './commands/types';
export { COMMAND_CATEGORIES } from './commands/types';
import type { CommandDoc, CommandExercise } from './commands/types';
import { PART1_FILE_DIR_COMMANDS } from './commands/part1FilesDirs';
import { PART2_TEXT_SEARCH_COMMANDS } from './commands/part2TextSearch';
import { PART3_PERM_USERS_PROC_COMMANDS } from './commands/part3PermUsersProc';
import { PART4_DISK_NET_SSH_DEVOPS_COMMANDS } from './commands/part4DiskNetSshDevops';

export const COMMANDS_DOCS: CommandDoc[] = [
  ...PART1_FILE_DIR_COMMANDS,
  ...PART2_TEXT_SEARCH_COMMANDS,
  ...PART3_PERM_USERS_PROC_COMMANDS,
  ...PART4_DISK_NET_SSH_DEVOPS_COMMANDS,
];

export const COMMON_FLAGS_CHEAT_SHEET: { flag: string; meaning: string; example: string }[] = [
  { flag: '-a', meaning: 'All / archive / append (depends on command)', example: 'ls -a | cp -a | usermod -aG' },
  { flag: '-b', meaning: 'Backup / batch / number non-empty lines', example: 'cat -b | top -b | cp -b' },
  { flag: '-c', meaning: 'Count / create / command / packet count', example: 'grep -c | tar -cvf | ping -c 4' },
  { flag: '-d', meaning: 'Directory / delimiter / depth / detached', example: 'ls -ld | cut -d: | docker run -d' },
  { flag: '-f', meaning: 'Force / file / follow / full format', example: 'rm -f | tail -f | ps -ef' },
  { flag: '-h', meaning: 'Human-readable sizes / help / no-dereference', example: 'df -h | ls -lh | free -h' },
  { flag: '-i', meaning: 'Interactive prompt / ignore case / interface / inode', example: 'rm -i | grep -i | tcpdump -i eth0' },
  { flag: '-l', meaning: 'Long listing / lines / listening sockets', example: 'ls -l | wc -l | ss -tulpn' },
  { flag: '-n', meaning: 'Numeric / line numbers / count / no-clobber', example: 'ss -n | grep -n | head -n 20' },
  { flag: '-p', meaning: 'Parents / preserve / port / process', example: 'mkdir -p | ssh -p 2222 | ss -p' },
  { flag: '-r / -R', meaning: 'Recursive / reverse order', example: 'cp -r | chmod -R | ls -ltr' },
  { flag: '-s', meaning: 'Summary / silent / size / symbolic link', example: 'du -sh | curl -s | ln -s' },
  { flag: '-t', meaning: 'Sort by time / TCP / type / target-directory', example: 'ls -lt | ss -t | mount -t' },
  { flag: '-u', meaning: 'User / update / UDP / unique', example: 'ps -u | cp -u | ss -u | sort -u' },
  { flag: '-v', meaning: 'Verbose / invert match', example: 'cp -v | grep -v | ssh -vvv' },
  { flag: '-x', meaning: 'Extract / execute / one-file-system', example: 'tar -xvf | chmod +x | cp -x' },
];

export const COMMAND_EXERCISES: CommandExercise[] = [
  {
    id: 1,
    level: 'Beginner',
    prompt: 'Display all files, including hidden files, with human-readable sizes.',
    answer: 'ls -lah',
    explanation: '-l enables long listing, -a shows hidden dotfiles, and -h prints human-readable sizes (K/M/G).',
  },
  {
    id: 2,
    level: 'Beginner',
    prompt: 'Find all .conf files under /etc.',
    answer: 'find /etc -name "*.conf"',
    explanation: 'find searches recursively from /etc and -name filters matching filenames.',
  },
  {
    id: 3,
    level: 'Intermediate',
    prompt: 'Find which process is listening on TCP port 8080.',
    answer: 'sudo ss -tulpn | grep :8080   (or sudo lsof -i :8080)',
    explanation: 'ss -tulpn displays listening TCP/UDP sockets numerically with owning process PIDs.',
  },
  {
    id: 4,
    level: 'Beginner',
    prompt: 'Show the last 50 lines of a log and follow new entries.',
    answer: 'tail -n 50 -f /var/log/syslog   (or -F for rotated logs)',
    explanation: '-n 50 starts from the last 50 lines and -f / -F streams appended lines live.',
  },
  {
    id: 5,
    level: 'Beginner',
    prompt: 'Show the Linux kernel routing table.',
    answer: 'ip route',
    explanation: 'ip route displays default gateways, subnet routes, and active interfaces.',
  },
  {
    id: 6,
    level: 'Intermediate',
    prompt: 'Display all TCP and UDP listening ports numerically.',
    answer: 'ss -tuln',
    explanation: '-t (TCP), -u (UDP), -l (listening), -n (numeric addresses and ports without DNS slowdown).',
  },
  {
    id: 7,
    level: 'Beginner',
    prompt: 'Search recursively for the word "error" in /var/log, ignoring case.',
    answer: 'grep -ri "error" /var/log/',
    explanation: '-r searches subdirectories recursively and -i makes matching case-insensitive.',
  },
  {
    id: 8,
    level: 'Beginner',
    prompt: 'Display filesystem disk space in human-readable format with filesystem type.',
    answer: 'df -hT',
    explanation: '-h formats sizes cleanly and -T prints filesystem type (ext4, xfs, tmpfs).',
  },
  {
    id: 9,
    level: 'Beginner',
    prompt: 'Display RAM and swap usage in human-readable units.',
    answer: 'free -h',
    explanation: 'free -h summarizes Mem and Swap totals, used, free, buff/cache, and available memory.',
  },
  {
    id: 10,
    level: 'Beginner',
    prompt: 'Show all running processes in full format.',
    answer: 'ps -ef   (or ps aux)',
    explanation: 'ps -ef selects every process (-e) with full columns (-f: UID, PID, PPID, CMD).',
  },
];
