/** Logo de OpenGains (docs/marca/logo.svg): cimera roja y casco del color del texto. «tam» es el alto. */
export function Logo({ tam = 28, titulo }: { tam?: number; titulo?: string }) {
  return (
    <svg width={Math.round(tam * 398 / 451)} height={tam} viewBox="729 680 398 451" fill="currentColor"
      role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true} className="icono">
      <path className="logo-cimera" d="M752 789 C822 691 949 652 1127 701 L1030 796 C968 767 908 780 857 816 C807 851 789 903 781 960 C774 1041 756 1097 729 1131 C751 1076 745 1020 739 981 C724 893 751 827 818 764 C793 768 770 778 752 789 Z" />
      <path d="M799 967 C795 887 830 838 895 813 C947 793 1008 802 1048 857 L1087 1002 L1054 986 L1039 926 Q1038 924 1034 924 L920 906 Q968 942 1021 960 L1050 1118 L907 1034 L814 1061 C828 1035 839 1009 845 988 C852 959 829 946 799 967 Z" />
    </svg>
  );
}

/** Logo con el nombre, para cabeceras y «Acerca de». */
export function Marca({ tam = 28 }: { tam?: number }) {
  return <span className="marca"><Logo tam={tam} />OpenGains</span>;
}
