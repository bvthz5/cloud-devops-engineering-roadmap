# 05 — Linux Kernel Module (LKM) and Character Device Driver Development

Linux is a **monolithic, modular kernel**: its core runs in privileged Ring 0, yet new drivers, filesystems, and security hooks can be dynamically inserted into or removed from a running kernel without rebooting via **Loadable Kernel Modules (LKMs)**. Understanding module lifecycles, character device drivers, safe user-kernel memory transfer, and kernel locking is vital for driver engineering and low-level Linux troubleshooting.

---

## 1. Kernel Space vs User Space Programming Rules

Writing kernel C code is fundamentally different from writing user-space POSIX C:

| Aspect | User Space (Ring 3) | Kernel Space (Ring 0) |
| :--- | :--- | :--- |
| **Standard Library** | `glibc` (`printf`, `malloc`, `open`) | **None!** Use kernel APIs (`pr_info`, `kmalloc`/`kzalloc`, `vmalloc`) |
| **Stack Size** | ~8 MB (dynamically grows) | **Tiny fixed stack (8–16 KB on x86_64)** — never put large arrays on stack |
| **Floating Point** | Allowed freely | **Forbidden** (kernel does not save FPU/SSE registers on syscall entry) |
| **Memory Faults** | Kills only the buggy process (`SIGSEGV`) | **Kernel Oops or full-system Kernel Panic** |
| **Memory Allocation** | `malloc()` (may swap/sleep) | `kmalloc(sz, GFP_KERNEL)` (may sleep) or `GFP_ATOMIC` (interrupt safe) |
| **Memory Cleanup** | OS reclaims all leaked memory on exit | **Leaked kernel RAM stays leaked until reboot!** |

---

## 2. Out-of-Tree Loadable Kernel Module (LKM) Anatomy

### Minimal LKM Source (`hello_lkm.c`)

```c
#include <linux/init.h>
#include <linux/kernel.h>
#include <linux/module.h>
#include <linux/moduleparam.h>

static char *target_env = "lab";
module_param(target_env, charp, 0444);
MODULE_PARM_DESC(target_env, "Environment label printed on module load");

/* __init marks memory to be freed after initialization completes (built-in) */
static int __init hello_init(void)
{
    pr_info("hello_lkm: loaded successfully (env=%s)\n", target_env);
    return 0; /* Non-zero return (e.g., -ENOMEM) aborts loading */
}

static void __exit hello_exit(void)
{
    pr_info("hello_lkm: unloaded cleanly\n");
}

module_init(hello_init);
module_exit(hello_exit);

MODULE_LICENSE("GPL");
MODULE_AUTHOR("Systems Engineering Roadmap");
MODULE_DESCRIPTION("Minimal out-of-tree Linux Kernel Module");
MODULE_VERSION("1.0");
```

> **Why `MODULE_LICENSE("GPL")` Matters:** The kernel marks sensitive internal APIs with `EXPORT_SYMBOL_GPL()`. Loading a module without a GPL-compatible license blocks access to those symbols and sets the **proprietary taint flag (`P`)** in `/proc/sys/kernel/tainted`.

### Kernel Logging Levels (`printk` / `pr_*`)

Prefer `pr_info()`, `pr_warn()`, `pr_err()`, and `pr_debug()` over raw `printk(KERN_INFO ...)`. They automatically format messages into the kernel ring buffer inspected via `dmesg -wT` (or `journalctl -k -f`).

### Out-of-Tree Kbuild `Makefile`

Kernel modules are NEVER compiled directly with `gcc`; they MUST use the kernel's **Kbuild** system so compiler flags, struct layouts, and version magic (`vermagic`) match the running kernel:

```makefile
obj-m += hello_lkm.o

KDIR ?= /lib/modules/$(shell uname -r)/build

all:
	$(MAKE) -C $(KDIR) M=$(CURDIR) modules

clean:
	$(MAKE) -C $(KDIR) M=$(CURDIR) clean
```

### LKM Management Lifecycle Commands

```bash
# Build hello_lkm.ko against currently installed kernel headers
make

# Inspect metadata (license, author, parameters, vermagic)
modinfo hello_lkm.ko

# Insert module directly from file path (does NOT resolve dependencies)
sudo insmod ./hello_lkm.ko target_env="staging"

# Verify loaded module & kernel ring buffer logs
lsmod | grep hello_lkm
dmesg | tail -n 5

# Inspect exported parameter in sysfs
cat /sys/module/hello_lkm/parameters/target_env

# Unload module cleanly (fails with EBUSY if refcount > 0)
sudo rmmod hello_lkm

# Note: For modules installed under /lib/modules/$(uname -r)/extra/,
# run `sudo depmod -a` and use `sudo modprobe hello_lkm` / `sudo modprobe -r hello_lkm`
```

---

## 3. Character Device Driver Architecture

Linux classifies hardware and pseudo-devices into three driver families:
1. **Character devices (`c`)**: Stream-oriented byte access (`/dev/null`, `/dev/ttyS0`, `/dev/urandom`, custom sensors).
2. **Block devices (`b`)**: Random-access fixed-size sectors buffered through the page cache (`/dev/nvme0n1`, `/dev/sda`).
3. **Network interfaces**: Packet-oriented (`struct net_device`, `eth0`, `ens3`) without `/dev` nodes.

### End-to-End Request Flow Through a Character Driver

```text
  User Space:   fd = open("/dev/mychardev", O_RDWR);
                write(fd, "hello", 5);   /   read(fd, buf, 5);
                     │
                     ▼  syscall
  VFS Layer:    Resolves /dev/mychardev inode -> Major:240, Minor:0
                Looks up struct cdev registered for (240, 0)
                Binds file->f_op = &mychar_fops
                     │
                     ▼  function pointer dispatch
  Driver Code:  mychar_open() / mychar_write() / mychar_read() / mychar_ioctl()
                  ├── Acquires kernel mutex (mutex_lock_interruptible)
                  ├── Transfers bytes safely via copy_from_user() / copy_to_user()
                  └── Releases mutex and returns byte count or -errno
```

### Safe User-Kernel Memory Transfer (`copy_to_user` / `copy_from_user`)

A driver **must NEVER directly dereference a `__user` pointer** (e.g., `memcpy(kbuf, user_buf, len)`):
- Modern CPUs enforce **SMAP** (Supervisor Mode Access Prevention), immediately triggering a kernel fault if Ring 0 directly touches user virtual memory.
- A malicious process could pass a kernel address as `user_buf` to read/corrupt arbitrary kernel memory.
- The user page might currently be swapped out to disk and require a safe page fault handler.

Always use:
- **`unsigned long copy_from_user(void *to, const void __user *from, unsigned long n)`**
- **`unsigned long copy_to_user(void __user *to, const void *from, unsigned long n)`**

Both return the number of bytes that **could NOT be copied** (`0` on complete success; if non-zero, immediately return `-EFAULT`).

---

## 4. Complete Production-Style Character Device Driver (`mychardev.c`)

This driver dynamically allocates a Major/Minor pair (`alloc_chrdev_region`), registers `struct cdev` + `struct file_operations`, automatically creates `/dev/mychardev` via `class_create`/`device_create`, protects its internal ring buffer with a kernel `mutex`, supports an `ioctl` clear command, and cleanly unwinds resources on error via `goto`:

```c
#include <linux/cdev.h>
#include <linux/device.h>
#include <linux/fs.h>
#include <linux/init.h>
#include <linux/ioctl.h>
#include <linux/kernel.h>
#include <linux/module.h>
#include <linux/mutex.h>
#include <linux/uaccess.h>
#include <linux/version.h>

#define DEVICE_NAME "mychardev"
#define CLASS_NAME  "mychar_class"
#define BUF_CAPACITY 1024

/* Define custom IOCTL command using Linux _IO macro */
#define MYCHAR_IOC_MAGIC  'k'
#define MYCHAR_IOC_CLEAR  _IO(MYCHAR_IOC_MAGIC, 1)

static dev_t dev_num;
static struct cdev my_cdev;
static struct class *my_class;
static struct device *my_device;

static char kbuf[BUF_CAPACITY];
static size_t data_len;
static DEFINE_MUTEX(buf_mutex);

static int mychar_open(struct inode *inode, struct file *file)
{
    pr_info("%s: opened (major=%d, minor=%d)\n",
            DEVICE_NAME, imajor(inode), iminor(inode));
    return 0;
}

static int mychar_release(struct inode *inode, struct file *file)
{
    pr_info("%s: closed\n", DEVICE_NAME);
    return 0;
}

static ssize_t mychar_read(struct file *file, char __user *ubuf,
                           size_t count, loff_t *ppos)
{
    ssize_t to_copy;

    if (mutex_lock_interruptible(&buf_mutex))
        return -ERESTARTSYS;

    if (*ppos >= data_len) {
        mutex_unlock(&buf_mutex);
        return 0; /* EOF */
    }

    to_copy = min_t(size_t, count, data_len - *ppos);
    if (copy_to_user(ubuf, kbuf + *ppos, to_copy) != 0) {
        mutex_unlock(&buf_mutex);
        return -EFAULT;
    }

    *ppos += to_copy;
    mutex_unlock(&buf_mutex);
    return to_copy;
}

static ssize_t mychar_write(struct file *file, const char __user *ubuf,
                            size_t count, loff_t *ppos)
{
    ssize_t to_copy;

    if (mutex_lock_interruptible(&buf_mutex))
        return -ERESTARTSYS;

    to_copy = min_t(size_t, count, BUF_CAPACITY);
    if (copy_from_user(kbuf, ubuf, to_copy) != 0) {
        mutex_unlock(&buf_mutex);
        return -EFAULT;
    }

    data_len = to_copy;
    *ppos = to_copy;
    mutex_unlock(&buf_mutex);
    return to_copy;
}

static long mychar_ioctl(struct file *file, unsigned int cmd, unsigned long arg)
{
    if (_IOC_TYPE(cmd) != MYCHAR_IOC_MAGIC)
        return -ENOTTY;

    switch (cmd) {
    case MYCHAR_IOC_CLEAR:
        if (mutex_lock_interruptible(&buf_mutex))
            return -ERESTARTSYS;
        memset(kbuf, 0, sizeof(kbuf));
        data_len = 0;
        mutex_unlock(&buf_mutex);
        pr_info("%s: buffer cleared via ioctl\n", DEVICE_NAME);
        return 0;
    default:
        return -ENOTTY;
    }
}

static const struct file_operations mychar_fops = {
    .owner          = THIS_MODULE,
    .open           = mychar_open,
    .read           = mychar_read,
    .write          = mychar_write,
    .unlocked_ioctl = mychar_ioctl,
    .release        = mychar_release,
};

static int __init mychar_init(void)
{
    int ret;

    ret = alloc_chrdev_region(&dev_num, 0, 1, DEVICE_NAME);
    if (ret < 0)
        return ret;

    cdev_init(&my_cdev, &mychar_fops);
    my_cdev.owner = THIS_MODULE;

    ret = cdev_add(&my_cdev, dev_num, 1);
    if (ret < 0)
        goto err_unregister;

#if LINUX_VERSION_CODE >= KERNEL_VERSION(6, 4, 0)
    my_class = class_create(CLASS_NAME);
#else
    my_class = class_create(THIS_MODULE, CLASS_NAME);
#endif
    if (IS_ERR(my_class)) {
        ret = PTR_ERR(my_class);
        goto err_cdev;
    }

    my_device = device_create(my_class, NULL, dev_num, NULL, DEVICE_NAME);
    if (IS_ERR(my_device)) {
        ret = PTR_ERR(my_device);
        goto err_class;
    }

    pr_info("%s: registered /dev/%s (major=%d, minor=%d)\n",
            DEVICE_NAME, DEVICE_NAME, MAJOR(dev_num), MINOR(dev_num));
    return 0;

err_class:
    class_destroy(my_class);
err_cdev:
    cdev_del(&my_cdev);
err_unregister:
    unregister_chrdev_region(dev_num, 1);
    return ret;
}

static void __exit mychar_exit(void)
{
    device_destroy(my_class, dev_num);
    class_destroy(my_class);
    cdev_del(&my_cdev);
    unregister_chrdev_region(dev_num, 1);
    pr_info("%s: unregistered cleanly\n", DEVICE_NAME);
}

module_init(mychar_init);
module_exit(mychar_exit);

MODULE_LICENSE("GPL");
MODULE_AUTHOR("Systems Engineering Roadmap");
MODULE_DESCRIPTION("Safe character device driver with mutex and ioctl");
```

Testing the driver from user space:

```bash
sudo insmod ./mychardev.ko
ls -l /dev/mychardev
echo "Kernel Driver Test" | sudo tee /dev/mychardev
sudo cat /dev/mychardev
sudo rmmod mychardev
```

---

## 5. Kernel Concurrency: Spinlocks vs Mutexes

Multiple CPU cores and hardware interrupt handlers can execute your driver code simultaneously. Choosing the wrong synchronization primitive will either deadlock the CPU or panic the kernel:

| Property | `spinlock_t` (`spin_lock_irqsave`) | `struct mutex` (`mutex_lock_interruptible`) |
| :--- | :--- | :--- |
| **Contention Behavior** | **Busy-waits** (spins CPU burning cycles) | **Sleeps** (yields CPU via scheduler) |
| **Allowed Context** | Process context **AND** Interrupt / Atomic context | **Process context ONLY** (never in IRQ/softirq) |
| **Can Sleep While Held?** | **STRICTLY FORBIDDEN** (no `kmalloc(GFP_KERNEL)`, no `copy_to_user`!) | **Yes** (safe to call `copy_to_user`, `kmalloc(GFP_KERNEL)`, disk I/O) |
| **Ideal Hold Duration** | Nanoseconds to a few microseconds | Longer critical sections or blocking operations |

> **Golden Rule:** Because `copy_to_user()` and `copy_from_user()` can trigger page faults that sleep waiting on swap/disk I/O, you must **ALWAYS protect them with a `struct mutex`, NEVER with a `spinlock_t`**! Holding a spinlock while sleeping triggers `BUG: scheduling while atomic` and crashes the kernel.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Linux Kernel Source Tree and Custom Compilation](./04-Linux-Kernel-Source-Tree-and-Custom-Compilation.md) | [Index](../../../README.md) | [06 - VFS Filesystem Internals and Kernel Tracing →](./06-VFS-Filesystem-Internals-and-Kernel-Tracing.md) |
