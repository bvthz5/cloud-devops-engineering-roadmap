export type PortCategory =
  | 'Core & Well-Known'
  | 'Web & Application'
  | 'Linux & VPN'
  | 'Databases & Search'
  | 'DevOps, K8s & Monitoring'
  | 'Windows & Active Directory'
  | 'Email';

export interface PortEntry {
  port: string;
  protocol: 'TCP' | 'UDP' | 'TCP/UDP';
  service: string;
  category: PortCategory;
  purpose: string;
  mustMemorize?: boolean;
}

export interface PortQuizQuestion {
  id: number;
  question: string;
  options: string[];
  correct: string;
}

export const IANA_PORT_RANGES: { range: string; category: string; purpose: string }[] = [
  { range: '0–1023', category: 'Well-known ports', purpose: 'Standard system and privileged core network services' },
  { range: '1024–49151', category: 'Registered ports', purpose: 'Application, database, container, and vendor services' },
  { range: '49152–65535', category: 'Dynamic / private ports', purpose: 'Ephemeral ports used for temporary outbound client connections' },
];

export const MUST_MEMORIZE_PORTS = [
  '22', '53', '67', '68', '80', '443', '123', '161',
  '389', '445', '3306', '3389', '5432', '6379', '6443', '27017',
];

export const PORT_CATEGORIES: PortCategory[] = [
  'Core & Well-Known',
  'Web & Application',
  'Linux & VPN',
  'Databases & Search',
  'DevOps, K8s & Monitoring',
  'Windows & Active Directory',
  'Email',
];

export const PORTS_DATA: PortEntry[] = [
  // 1. Core & Well-Known
  { port: '20', protocol: 'TCP', service: 'FTP Data', category: 'Core & Well-Known', purpose: 'FTP active data transfer channel' },
  { port: '21', protocol: 'TCP', service: 'FTP Control', category: 'Core & Well-Known', purpose: 'FTP command/control channel (cleartext — prefer SFTP 22)' },
  { port: '22', protocol: 'TCP', service: 'SSH / SFTP / SCP', category: 'Core & Well-Known', purpose: 'Secure remote login & encrypted file transfer (use Azure Bastion instead of public IP)', mustMemorize: true },
  { port: '23', protocol: 'TCP', service: 'Telnet', category: 'Core & Well-Known', purpose: 'Unencrypted remote login (legacy — disable everywhere)' },
  { port: '25', protocol: 'TCP', service: 'SMTP', category: 'Core & Well-Known', purpose: 'Mail server-to-server email sending' },
  { port: '53', protocol: 'TCP/UDP', service: 'DNS', category: 'Core & Well-Known', purpose: 'Domain name resolution (UDP queries; TCP zone transfers & large responses)', mustMemorize: true },
  { port: '67', protocol: 'UDP', service: 'DHCP Server', category: 'Core & Well-Known', purpose: 'DHCP server listener for dynamic IP DORA leases', mustMemorize: true },
  { port: '68', protocol: 'UDP', service: 'DHCP Client', category: 'Core & Well-Known', purpose: 'DHCP client port receiving IP leases', mustMemorize: true },
  { port: '69', protocol: 'UDP', service: 'TFTP', category: 'Core & Well-Known', purpose: 'Trivial File Transfer Protocol (PXE network boot)' },
  { port: '80', protocol: 'TCP', service: 'HTTP', category: 'Core & Well-Known', purpose: 'Unencrypted web traffic (redirect to 443 HTTPS)', mustMemorize: true },
  { port: '110', protocol: 'TCP', service: 'POP3', category: 'Core & Well-Known', purpose: 'Unencrypted email retrieval' },
  { port: '123', protocol: 'UDP', service: 'NTP', category: 'Core & Well-Known', purpose: 'Network Time Protocol clock synchronization (critical for TLS, Kerberos & SAS)', mustMemorize: true },
  { port: '143', protocol: 'TCP', service: 'IMAP', category: 'Core & Well-Known', purpose: 'Unencrypted email mailbox access' },
  { port: '161', protocol: 'UDP', service: 'SNMP', category: 'Core & Well-Known', purpose: 'Network device polling & monitoring', mustMemorize: true },
  { port: '162', protocol: 'UDP', service: 'SNMP Trap', category: 'Core & Well-Known', purpose: 'Asynchronous monitoring alert notifications' },
  { port: '179', protocol: 'TCP', service: 'BGP', category: 'Core & Well-Known', purpose: 'Border Gateway Protocol internet & ExpressRoute/VPN routing' },
  { port: '389', protocol: 'TCP/UDP', service: 'LDAP', category: 'Core & Well-Known', purpose: 'Active Directory & directory service lookups', mustMemorize: true },
  { port: '443', protocol: 'TCP', service: 'HTTPS', category: 'Core & Well-Known', purpose: 'TLS-encrypted web traffic, Azure Bastion, and OpenVPN TCP fallback', mustMemorize: true },
  { port: '445', protocol: 'TCP', service: 'SMB', category: 'Core & Well-Known', purpose: 'Windows file sharing & Azure Files SMB 3.0 mounts', mustMemorize: true },
  { port: '465', protocol: 'TCP', service: 'SMTPS', category: 'Core & Well-Known', purpose: 'SMTP over implicit TLS' },
  { port: '514', protocol: 'UDP', service: 'Syslog', category: 'Core & Well-Known', purpose: 'Traditional Linux & firewall system logging' },
  { port: '587', protocol: 'TCP', service: 'SMTP Submission', category: 'Core & Well-Known', purpose: 'Authenticated client email submission (STARTTLS)' },
  { port: '636', protocol: 'TCP', service: 'LDAPS', category: 'Core & Well-Known', purpose: 'LDAP over TLS' },
  { port: '993', protocol: 'TCP', service: 'IMAPS', category: 'Core & Well-Known', purpose: 'Secure IMAP over TLS' },
  { port: '995', protocol: 'TCP', service: 'POP3S', category: 'Core & Well-Known', purpose: 'Secure POP3 over TLS' },
  { port: '5900', protocol: 'TCP', service: 'VNC', category: 'Core & Well-Known', purpose: 'Graphical remote desktop screen sharing' },

  // 2. Web & Application
  { port: '3000', protocol: 'TCP', service: 'Node.js / React / Grafana', category: 'Web & Application', purpose: 'Local Node/React dev server & Grafana default UI port' },
  { port: '4000', protocol: 'TCP', service: 'Custom App Server', category: 'Web & Application', purpose: 'Common GraphQL / Phoenix / custom backend dev port' },
  { port: '4200', protocol: 'TCP', service: 'Angular CLI', category: 'Web & Application', purpose: 'Angular local development server' },
  { port: '5000', protocol: 'TCP', service: 'Flask / Python App', category: 'Web & Application', purpose: 'Flask, Docker Registry v2, and custom HTTP apps' },
  { port: '5001', protocol: 'TCP', service: '.NET HTTPS Dev', category: 'Web & Application', purpose: 'ASP.NET Core local HTTPS development endpoint' },
  { port: '5173', protocol: 'TCP', service: 'Vite Dev Server', category: 'Web & Application', purpose: 'Default Vite frontend development server' },
  { port: '8000', protocol: 'TCP', service: 'Django / Python HTTP', category: 'Web & Application', purpose: 'Django & Python HTTP development servers' },
  { port: '8080', protocol: 'TCP', service: 'HTTP Alternative', category: 'Web & Application', purpose: 'Tomcat, Jenkins, Spring Boot & reverse-proxy backend port' },
  { port: '8081', protocol: 'TCP', service: 'HTTP Alternative 2', category: 'Web & Application', purpose: 'Nexus Repository, secondary web proxy & microservices' },
  { port: '8443', protocol: 'TCP', service: 'HTTPS Alternative', category: 'Web & Application', purpose: 'Alternate TLS web application & admin console port' },
  { port: '9000', protocol: 'TCP', service: 'PHP-FPM / SonarQube', category: 'Web & Application', purpose: 'PHP FastCGI Process Manager & custom app servers' },

  // 3. Linux & VPN
  { port: '111', protocol: 'TCP/UDP', service: 'RPCbind', category: 'Linux & VPN', purpose: 'Portmapper required for NFSv3 RPC services' },
  { port: '500', protocol: 'UDP', service: 'IKE / IPsec', category: 'Linux & VPN', purpose: 'IPsec VPN Phase 1 key negotiation (Azure S2S VPN)' },
  { port: '1194', protocol: 'TCP/UDP', service: 'OpenVPN', category: 'Linux & VPN', purpose: 'Default OpenVPN tunnel port (UDP preferred; TCP 443 alt)' },
  { port: '1701', protocol: 'UDP', service: 'L2TP', category: 'Linux & VPN', purpose: 'Layer 2 Tunneling Protocol (commonly paired with IPsec)' },
  { port: '1812', protocol: 'UDP', service: 'RADIUS Auth', category: 'Linux & VPN', purpose: 'RADIUS network/VPN user authentication' },
  { port: '1813', protocol: 'UDP', service: 'RADIUS Accounting', category: 'Linux & VPN', purpose: 'RADIUS session & billing accounting logs' },
  { port: '4500', protocol: 'UDP', service: 'IPsec NAT-T', category: 'Linux & VPN', purpose: 'IPsec NAT Traversal encapsulation' },
  { port: '51820', protocol: 'UDP', service: 'WireGuard', category: 'Linux & VPN', purpose: 'Modern high-speed Linux kernel VPN tunnel' },

  // 4. Databases & Search
  { port: '1433', protocol: 'TCP', service: 'Microsoft SQL Server', category: 'Databases & Search', purpose: 'MS SQL & Azure SQL Database TDS connection (use Private Endpoint)' },
  { port: '1521', protocol: 'TCP', service: 'Oracle Database', category: 'Databases & Search', purpose: 'Oracle TNS listener port' },
  { port: '3306', protocol: 'TCP', service: 'MySQL / MariaDB', category: 'Databases & Search', purpose: 'Default MySQL & Azure Database for MySQL port', mustMemorize: true },
  { port: '5432', protocol: 'TCP', service: 'PostgreSQL', category: 'Databases & Search', purpose: 'Default PostgreSQL port', mustMemorize: true },
  { port: '5984', protocol: 'TCP', service: 'CouchDB', category: 'Databases & Search', purpose: 'Apache CouchDB HTTP REST API' },
  { port: '6379', protocol: 'TCP', service: 'Redis', category: 'Databases & Search', purpose: 'In-memory key-value cache (6380 for TLS in Azure Cache for Redis)', mustMemorize: true },
  { port: '7000', protocol: 'TCP', service: 'Cassandra Inter-Node', category: 'Databases & Search', purpose: 'Apache Cassandra cluster node-to-node gossip/data' },
  { port: '9042', protocol: 'TCP', service: 'Cassandra CQL', category: 'Databases & Search', purpose: 'Apache Cassandra native CQL client port' },
  { port: '9200', protocol: 'TCP', service: 'Elasticsearch HTTP', category: 'Databases & Search', purpose: 'Elasticsearch REST/JSON search API' },
  { port: '9300', protocol: 'TCP', service: 'Elasticsearch Transport', category: 'Databases & Search', purpose: 'Elasticsearch internal cluster node communication' },
  { port: '27017', protocol: 'TCP', service: 'MongoDB', category: 'Databases & Search', purpose: 'Default MongoDB database server port', mustMemorize: true },

  // 5. DevOps, K8s & Monitoring
  { port: '2375', protocol: 'TCP', service: 'Docker API (Plain)', category: 'DevOps, K8s & Monitoring', purpose: 'Unencrypted remote Docker daemon API (never expose publicly!)' },
  { port: '2376', protocol: 'TCP', service: 'Docker API (TLS)', category: 'DevOps, K8s & Monitoring', purpose: 'TLS-authenticated remote Docker Engine API' },
  { port: '2377', protocol: 'TCP', service: 'Docker Swarm Mgmt', category: 'DevOps, K8s & Monitoring', purpose: 'Docker Swarm cluster manager communication' },
  { port: '2379', protocol: 'TCP', service: 'etcd Client', category: 'DevOps, K8s & Monitoring', purpose: 'Kubernetes state store client API' },
  { port: '2380', protocol: 'TCP', service: 'etcd Peer', category: 'DevOps, K8s & Monitoring', purpose: 'etcd cluster peer-to-peer Raft consensus' },
  { port: '4317', protocol: 'TCP', service: 'OpenTelemetry gRPC', category: 'DevOps, K8s & Monitoring', purpose: 'OTLP telemetry ingestion over gRPC' },
  { port: '4318', protocol: 'TCP', service: 'OpenTelemetry HTTP', category: 'DevOps, K8s & Monitoring', purpose: 'OTLP telemetry ingestion over HTTP' },
  { port: '4789', protocol: 'UDP', service: 'Docker Swarm VXLAN', category: 'DevOps, K8s & Monitoring', purpose: 'Overlay network VXLAN packet encapsulation' },
  { port: '5044', protocol: 'TCP', service: 'Logstash Beats', category: 'DevOps, K8s & Monitoring', purpose: 'Filebeat / Metricbeat log shipping to Logstash' },
  { port: '5601', protocol: 'TCP', service: 'Kibana', category: 'DevOps, K8s & Monitoring', purpose: 'ELK log visualization web UI' },
  { port: '6443', protocol: 'TCP', service: 'Kubernetes API Server', category: 'DevOps, K8s & Monitoring', purpose: 'kube-apiserver HTTPS endpoint used by kubectl', mustMemorize: true },
  { port: '7946', protocol: 'TCP/UDP', service: 'Docker Swarm Node', category: 'DevOps, K8s & Monitoring', purpose: 'Swarm container network discovery' },
  { port: '9090', protocol: 'TCP', service: 'Prometheus', category: 'DevOps, K8s & Monitoring', purpose: 'Prometheus metrics server & PromQL UI' },
  { port: '9093', protocol: 'TCP', service: 'Alertmanager', category: 'DevOps, K8s & Monitoring', purpose: 'Prometheus Alertmanager routing UI/API' },
  { port: '9100', protocol: 'TCP', service: 'Node Exporter', category: 'DevOps, K8s & Monitoring', purpose: 'Linux host hardware & OS metrics endpoint' },
  { port: '10250', protocol: 'TCP', service: 'Kubernetes Kubelet', category: 'DevOps, K8s & Monitoring', purpose: 'Node kubelet API for logs, exec, and metrics' },
  { port: '10257', protocol: 'TCP', service: 'K8s Controller Mgr', category: 'DevOps, K8s & Monitoring', purpose: 'Kubernetes kube-controller-manager secure health/metrics' },
  { port: '10259', protocol: 'TCP', service: 'K8s Scheduler', category: 'DevOps, K8s & Monitoring', purpose: 'Kubernetes kube-scheduler secure health/metrics' },
  { port: '30000–32767', protocol: 'TCP/UDP', service: 'Kubernetes NodePort', category: 'DevOps, K8s & Monitoring', purpose: 'Default external NodePort service range on worker nodes' },

  // 6. Windows & Active Directory
  { port: '88', protocol: 'TCP/UDP', service: 'Kerberos', category: 'Windows & Active Directory', purpose: 'Active Directory & Entra Kerberos ticket authentication' },
  { port: '135', protocol: 'TCP', service: 'RPC Endpoint Mapper', category: 'Windows & Active Directory', purpose: 'Windows DCOM / WMI / AD replication RPC discovery' },
  { port: '137', protocol: 'UDP', service: 'NetBIOS Name', category: 'Windows & Active Directory', purpose: 'Legacy Windows NetBIOS name resolution' },
  { port: '138', protocol: 'UDP', service: 'NetBIOS Datagram', category: 'Windows & Active Directory', purpose: 'Legacy Windows NetBIOS datagram service' },
  { port: '139', protocol: 'TCP', service: 'NetBIOS Session', category: 'Windows & Active Directory', purpose: 'Legacy SMB over NetBIOS' },
  { port: '464', protocol: 'TCP/UDP', service: 'Kerberos Passwd', category: 'Windows & Active Directory', purpose: 'Active Directory Kerberos password change' },
  { port: '3268', protocol: 'TCP', service: 'Global Catalog LDAP', category: 'Windows & Active Directory', purpose: 'AD forest-wide Global Catalog queries' },
  { port: '3269', protocol: 'TCP', service: 'Global Catalog LDAPS', category: 'Windows & Active Directory', purpose: 'AD forest-wide Global Catalog over TLS' },
  { port: '3389', protocol: 'TCP/UDP', service: 'RDP', category: 'Windows & Active Directory', purpose: 'Windows Remote Desktop Protocol (use Azure Bastion over 443 instead)', mustMemorize: true },
  { port: '5985', protocol: 'TCP', service: 'WinRM HTTP', category: 'Windows & Active Directory', purpose: 'Windows Remote Management & Ansible Windows HTTP control' },
  { port: '5986', protocol: 'TCP', service: 'WinRM HTTPS', category: 'Windows & Active Directory', purpose: 'Windows Remote Management over TLS (Ansible / PowerShell Remoting)' },

  // 7. Email (Dedicated group view)
  { port: '25', protocol: 'TCP', service: 'SMTP (Relay)', category: 'Email', purpose: 'Mail server-to-server email transfer' },
  { port: '465', protocol: 'TCP', service: 'SMTPS', category: 'Email', purpose: 'Encrypted mail submission over implicit TLS' },
  { port: '587', protocol: 'TCP', service: 'SMTP Submission', category: 'Email', purpose: 'Authenticated client email submission (STARTTLS)' },
  { port: '110', protocol: 'TCP', service: 'POP3', category: 'Email', purpose: 'Retrieve email (unencrypted)' },
  { port: '995', protocol: 'TCP', service: 'POP3S', category: 'Email', purpose: 'Secure POP3 over TLS' },
  { port: '143', protocol: 'TCP', service: 'IMAP', category: 'Email', purpose: 'Access mailbox folders (unencrypted)' },
  { port: '993', protocol: 'TCP', service: 'IMAPS', category: 'Email', purpose: 'Secure IMAP over TLS' },
];

export const PORT_CHECK_COMMANDS: { label: string; cmd: string }[] = [
  { label: 'Check all listening TCP/UDP ports & PIDs', cmd: 'sudo ss -tulnp' },
  { label: 'Check if port 22 (SSH) is listening', cmd: "sudo ss -tulnp | grep ':22'" },
  { label: 'Find the process using port 8080', cmd: 'sudo lsof -i :8080' },
  { label: 'Test remote TCP port connectivity', cmd: 'nc -zv example.com 443' },
  { label: 'Scan local TCP & UDP listening ports', cmd: 'nmap -sT localhost && sudo nmap -sU localhost' },
  { label: 'Check IANA service-to-port map in Linux', cmd: 'grep -i ssh /etc/services' },
];

export const PORT_QUIZ_QUESTIONS: PortQuizQuestion[] = [
  { id: 1, question: 'Which port does SSH use by default?', options: ['21', '22', '23', '25'], correct: '22' },
  { id: 2, question: 'Which port is used by HTTPS?', options: ['80', '443', '8080', '8443'], correct: '443' },
  { id: 3, question: 'Which ports are used by DHCP?', options: ['20 and 21', '53 and 54', '67 and 68', '80 and 443'], correct: '67 and 68' },
  { id: 4, question: 'Which port does DNS commonly use?', options: ['22', '53', '110', '123'], correct: '53' },
  { id: 5, question: 'What is the default PostgreSQL port?', options: ['3306', '5432', '6379', '27017'], correct: '5432' },
  { id: 6, question: "Which port is the Kubernetes API server's default?", options: ['2375', '6443', '8080', '10250'], correct: '6443' },
  { id: 7, question: 'Which port does MySQL normally use?', options: ['1433', '1521', '3306', '5432'], correct: '3306' },
  { id: 8, question: 'Which port is commonly used by RDP?', options: ['22', '445', '3389', '5900'], correct: '3389' },
  { id: 9, question: 'Which port does the default Prometheus web interface use?', options: ['3000', '5601', '9090', '9100'], correct: '9090' },
  { id: 10, question: 'Which port does MongoDB normally use?', options: ['3306', '5432', '9200', '27017'], correct: '27017' },
];
