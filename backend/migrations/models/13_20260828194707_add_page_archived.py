from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "pages" ADD "archived_at" TIMESTAMPTZ;
        COMMENT ON COLUMN "migration_jobs"."kind" IS 'PAPYRS_HANDBOOKS: papyrs_handbooks\nPAPYRS_EMPLOYEES: papyrs_employees\nPAPYRS_REFORMAT: papyrs_reformat';
        CREATE INDEX IF NOT EXISTS "idx_pages_archive_f37330" ON "pages" ("archived_at");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_pages_archive_f37330";
        ALTER TABLE "pages" DROP COLUMN "archived_at";
        COMMENT ON COLUMN "migration_jobs"."kind" IS 'PAPYRS_HANDBOOKS: papyrs_handbooks\nPAPYRS_EMPLOYEES: papyrs_employees';"""


MODELS_STATE = (
    "eJztXWtv4rga/itRPs2R5ozaTtsdoaMjpZC27ABBkO7s7DKKTGLA28TOOE471Zz570dOgN"
    "wppkAh9bfi+EnSx/br9+r8VD3iQDf4cBdAqjaUnyoGHlQbSqb9vaIC309aeQMDYzfqGAaQ"
    "Ri1gHDAKbKY2lAlwA/heUR0Y2BT5DBGsNhQcui5vJHbAKMLTpCnE6HsILUamkM2iF/n723"
    "tFRdiBP2Cw+OnfWxMEXSfznsjhz47aLfbkR21tzK6jjvxpY8smbujhpLP/xGYEL3sjzHjr"
    "FGJIAYP89oyG/PX5283/zcV/FL9p0iV+xRTGgRMQuiz1746tpE21rJ5hWkPdtCxVgCCbYE"
    "4uwoyz8VOd8lf499np+W/nnz5enn96r6jRay5bfvsVPzohJgZG9PRM9Vd0HTAQ94g4TkiF"
    "HkBukdfmDNByYpeAHLcBo3luF0weLrke+GG5EE/ZjDN6cbGCyj+0QfNWG7w7u7j4F38koc"
    "COl0Vvfuksvsb5TvidIBowK/olQHIWtRHTcx6XRC+6JEwnS3fvVH86WYPpTyeVRPNLWZ5d"
    "sAHNGZBk+XmW+Q4gSnIasxWOD0hknF6sQ/HpRTXH0bUsyeABMECtkArJ5SyqfpP54vRsDa"
    "ovTs8qqY6uZamegWAGHcsHQfBIqCPCdwm0fqTvZEukxK0QIDoOvYjtNg4YwDYssL7Abkf5"
    "WIdrNWBgMlHF6FaHd319YGmtbrvXUILQh9QCjofwCM/b5r9uug1l6o3w0NSurxtK8ixRQX"
    "S5jhy6rBZDl/lRYhB4QXGYfh8avfIFsQTkxsZBNlP+p7goYDsbo/9MQmxz7pVxiFyGcPCB"
    "P++/6o5WyQqyOUH8zl4QfHfTJL/ran/m+W92jKuIMhKwKY3uEt3gKjcYBI8JoA7CUyuAEF"
    "vVS6h8bKrw9ZNY218IKLCAzdBDCeFXhLgQ4AoLNI3LET0mxN3VYli27HfeXxlGJzPvr9pm"
    "juS77pU+eHcacR98dxGDaRs1xTh+QIz7CO4hFpnledyOZnfNLNQ5a/CHjygMLMCKlLcAgw"
    "x5cCXt2RvkN4H5HT4s/jg+ObOCebPd1Yem1u1nFkBLM3V+5Sxqfcq1vsvLoOVNlC9t81bh"
    "P5W/jJ6e3x+W/cy/VP5OIGTEwuTRAk6ak0Xzoikz5jaFnPcNBjuL3MIobyTjdrniKASOgd"
    "2n+Qw8kmGfL5aVox76zoajnkXKUT/gxT5/+7x8d6zxkyXmQc/jnnemH74Q34Y7nQcoJvel"
    "3vSEsyLR14RCNMWf4VPBxM0xmwvIHBfDc/qS1uQVKXhchnWK04tgy4EujJXCoW4qvbtOR4"
    "3YHgP7/hFQx1pJOywxV6/myOvPA+iC6H95I3xnXS5wQmEwi1XjF9I0iO9lLrTsI5P0a/Hl"
    "g+lLZ1MfTI9XyV3NDggCNMUexCywPODAlxOlLe9YU8r4hLJSvO2ZsqNchB5xQvely7Ab3a"
    "SmswqEDmKWS6YvJEnj9+mQaY1o4moDOSMpdSGjSBQveWdevgVgMI3+Jf5s/qSyHbAkkya/"
    "Q1Zn1BT3ZZlac1S2wKrUmn8YEvFezrvXLq3m8nwNn+XleaXLkl/Keiw3d1Vu3Ud5oBvrEf"
    "otiu4qCh/IPXQEwy4plAy6CARdpEv4TbqEA0jF3IIpxEYOwYMb3N16BDld+/MFHhq56zoD"
    "U5Mq4wZsasOm1tJXeQF3qehHPpwSBX/h26lW7JcOpO3q83+rAQlpPFHivywKJ+o3qee/op"
    "4fUbNhPtsCu6t8ti3wrF7dtTutdu+mESVX8SSiEW7pfW1gdvWe2VAc6APKuCdqhG/0nj7Q"
    "Og0lfnV3hL8Yg1Z/oA+HDYXnSfoUBtHCeP3EHoaYWBbVErC/7MPjTq+1CWZzB2WWYxP+qB"
    "A6KUgdktNWqYr6n+bqRMGlptgxejeL7vnswRzjgMEpoU8i0zqNqV3K1Pa9DwEDLAw2FfgJ"
    "em8iX/XDsYt4troqKPlbA+2aC3gKJmyE+3dXnfbwVm81lOwdX12SP6AAjZGL2NOmw5K9w/"
    "6GZr5Nig5McZuNEsgto9f5Os8itwh2n0bY1LVuQ+G52SM80IfmoN00+QhSyMfMZocyhNAb"
    "Q4frFiIp5xnQi9LOj2fb2El+OXCchV62dr1RAqnDRr0HbSgIxyEdi3CcIGq3L+8klXkMHU"
    "pIWdlKpZGbhsgEt6JbeAzYTJjTNEaSWiQ1sZg31Veydzhc6aB2tcFn3Yy8Bx6g95BF7gOt"
    "2TTuenEzsG0S4ri9o2vDqNGFIIhabvVOv6UPPzeUGXR9Bwb3I9xqD/SmaQyGDcVBFNqM0G"
    "CEmx1d60Vgm0eHInRXa/dMvaf1mjp/PuK2JeczelJLHwxv2/3oYQ6kwQz5I2z0hrfGQG8o"
    "BAczQuEIG9fXi6bJJGo7DI0JUHuGHjaK2OSge6nV2OdWU6coaOLw3cjcXKL3WDHrARyK2z"
    "RdrXfHTZoYPcI3hnHT0a12t28MzIYyJWTqQgt5PqGs3K04wn2t/5WLBR/4T/FRNa+/TlN+"
    "ehHVL4OSGvZ6/kYZw36LMWxZ1vQGy5oWYyda1lTASQPl+SSGJWdFomVZUzaTIT+9XlDWJO"
    "sFXjXNO8daRR5IltfVGSH5CpBtJ4fwZ/D7RklHMinkNZNCXPgA3U2ttiV4j0bbA4KPoibb"
    "H239S0PhyBHWW22zoUAHRVNB+Ki6dU6qqz6oThoCdVcJ1zEEYum6gU5YBEqlsOi1jnYwIV"
    "5TCJkrXMKozL7eseGyUIheaLKsWct9aOSua7Oklml59nV+zu7PCqxtQnvFviXt62eILW7V"
    "wgb2Lm3Gebl5ia2YFKJX24ipindZB1wbUzBww6lQ6GfeX1YCP5uL64JxlZVddeL7HFDDFP"
    "7Ts7UOIz9bcRg5v5Y7HdImYmdwzvvv0XMxIa4Tb3m75/h8HYrPqxnml3JH+9L5y68pdZf9"
    "d6X/F+TD6cnJQUvezFG98/Ofxc/qTQFl3bhA3fiUktAvzduuFhJpTP1SG7afQjJ/4ZgkAZ"
    "7zuD0K5c0KGw6G8RlyHCgqRRKQlCACEiQuVwG2XVqBsJLxPHSPvC+2yaOlHbgueYSOJfyh"
    "hwJQfvBh6wU5MoD1FgNYMpPtLWayLVasaNSygJNBy2cDQgln0tP+jKe9ML0Oy9GOpjTKev"
    "udjEvd7enrq53ui57WP2Qsfe/18r3fI+xsmoW1wB6uH16N612sW63XujKMz8vKF2sGsDMm"
    "5H5ZE2Pp3X7H+KrrSR/o+S55gjDpM9CvjUFXM5ddKJwQ6sVKhahR/nGdAo+P1fUd/FLx5I"
    "3NK6EW4D06QZATR/xEhrTd6ugNhSNHeHDXiysaaYjjgsam0e139OgEB5t4PpfGzghfa+0O"
    "b5oA5PLffe1uGB3TAcKA/9a+aG1ebGk1DeNzW28o4BEgXnFp2YTcowMpaGSExQ6jNWXgsv"
    "/+MmGOxRHuU8JdIlAoWSuNkZRWnI8qrp9LOktT32KDVYDOFELSWfCh3iPfF6IzhZB05umM"
    "N1IBNhOAJLNw2kXou4gfMifkZc6ipIt56y5mSCmJa+TXPm5riZDDsfXh8CGOvs/sQQcBkV"
    "EpAOXgbH1wPBgEpank1bH3FKR+KQ67OR+NAbpZ9COLlJ8ePpxgh4xxyRhXpB8jHJ0Xu8Gw"
    "56BydR/a6i6E214nIrT8iF1JNCj9gbvqSFD2c3oyClSbKBCIdFMR7S1B1LBQYAdfZMMMsS"
    "fh/NQcTFK9PtVlcuJZokvlRQ3Mke2zPOaBTyhihicIeRD5Cw4in7CyapgVyagLgGRdZptK"
    "m0zouBR+cLLgQSkpiMw2fDbbMKKrSK9MNMyW9Kcm1UHlGGqQIntWak/GV1Zbk0kfaUnWxZ"
    "J8gDQQNCVTkBoaODv5jgdfVCLGety9huyenqxV0n+yoqSfX1vzq3zVWnb1V/n2EF08ckX7"
    "22u6R3/9H5wjKeg="
)
