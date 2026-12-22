import { useEffect } from 'react';
import { CheckCircle, AlertTriangle, Info, X, XCircle } from 'lucide-react';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  onClose: () => void;
  duration?: number;
}

export default function Toast({ message, type = 'info', onClose, duration = 4000 }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const typeConfig = {
    success: {
      icon: CheckCircle,
      iconColor: 'text-green-600',
      bg: 'bg-green-50',
      border: 'border-green-200',
    },
    error: {
      icon: XCircle,
      iconColor: 'text-red-600',
      bg: 'bg-red-50',
      border: 'border-red-200',
    },
    warning: {
      icon: AlertTriangle,
      iconColor: 'text-amber-600',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
    },
    info: {
      icon: Info,
      iconColor: 'text-blue-600',
      bg: 'bg-blue-50',
      border: 'border-blue-200',
    },
  };

  const config = typeConfig[type];
  const Icon = config.icon;

  return (
    <div className={`${config.bg} ${config.border} border rounded-lg shadow-lg p-4 flex items-start gap-3 min-w-[320px] max-w-md animate-[slide-in_0.3s_ease-out]`}>
      <Icon className={`w-5 h-5 ${config.iconColor} flex-shrink-0 mt-0.5`} />
      <p className="flex-1 text-gray-800 leading-relaxed">{message}</p>
      <button
        onClick={onClose}
        className="flex-shrink-0 p-1 text-gray-400 hover:text-gray-600 transition"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
