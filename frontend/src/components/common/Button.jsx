export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  ...props
}) {
  const variants = {
    primary: 'bg-[#8B4513] text-[#FFFCF5] hover:bg-[#72380F] focus:ring-[#D4A373] shadow-xs',
    secondary:
      'bg-[#FFFCF5] text-[#292524] border border-[#E3D8C8] hover:bg-[#F0E9DC] focus:ring-[#D4A373]',
    sage: 'bg-[#52796F] text-[#FFFCF5] hover:bg-[#416159] focus:ring-[#52796F]',
    danger: 'bg-[#DC2626] text-white hover:bg-red-700 focus:ring-red-400',
    ghost: 'bg-transparent text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#292524]',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-5 py-3 text-base',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
